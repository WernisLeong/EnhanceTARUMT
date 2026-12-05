import io
import os
from datetime import datetime
from utils.timezone import myt_now, myt_to_utc_naive
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, Image
from reportlab.pdfgen import canvas
from sqlalchemy import func

from models.lost_found import LostFoundItem
from models.replacement_class import ReplacementClassRequest
from models.activity_log import AdminActivityLog
from database.connection import db

class NumberedCanvas(canvas.Canvas):

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b"))

        self.setStrokeColor(colors.HexColor("#e2e8f0"))
        self.setLineWidth(0.6)
        self.line(36, 32, A4[0] - 36, 32)

        text_left = "TAR UMT • System Management & Intelligence Module • Confidential Official Report"
        self.drawString(36, 20, text_left)

        text_right = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(A4[0] - 36, 20, text_right)

        self.restoreState()

def _parse_date(date_str):

    if not date_str:
        return None
    try:
        return datetime.strptime(date_str.strip(), '%Y-%m-%d').date()
    except ValueError:
        return None

_LOGO_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'static', 'images', 'tarumt_logo.png')

def _format_log_id(raw_id):

    sid = str(raw_id or '').strip()
    if sid.startswith('L'):
        return sid
    try:
        return f"L{int(raw_id):010d}"
    except (ValueError, TypeError):
        return sid

def _build_logo_header(elements, title_text, subtitle_text, accent_color):

    styles = getSampleStyleSheet()

    uni_style = ParagraphStyle(
        'UniSubHeader', parent=styles['Normal'],
        fontName='Helvetica-Bold', fontSize=8, leading=10,
        textColor=colors.HexColor('#64748b'), spaceAfter=3,
        alignment=1
    )
    title_style = ParagraphStyle(
        'ReportTitle', parent=styles['Heading1'],
        fontName='Helvetica-Bold', fontSize=16, leading=20,
        textColor=colors.HexColor('#0f172a'), spaceAfter=3,
        alignment=1
    )
    subtitle_style = ParagraphStyle(
        'ReportSubtitle', parent=styles['Normal'],
        fontName='Helvetica', fontSize=8.5, leading=11,
        textColor=colors.HexColor('#64748b'), spaceAfter=0,
        alignment=1
    )

    logo_path = os.path.normpath(_LOGO_PATH)
    if os.path.exists(logo_path):
        logo_img = Image(logo_path, width=130, height=52, kind='proportional')
        logo_table = Table([[logo_img]], colWidths=[None])
        logo_table.setStyle(TableStyle([
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('LEFTPADDING', (0, 0), (-1, -1), 0),
            ('RIGHTPADDING', (0, 0), (-1, -1), 0),
            ('TOPPADDING', (0, 0), (-1, -1), 0),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ]))
        elements.append(logo_table)

    elements.append(Paragraph("TUNKU ABDUL RAHMAN UNIVERSITY OF MANAGEMENT AND TECHNOLOGY", uni_style))
    elements.append(Paragraph(title_text, title_style))
    elements.append(Paragraph(subtitle_text, subtitle_style))
    elements.append(Spacer(1, 8))

    elements.append(HRFlowable(width="100%", thickness=0.6, color=colors.HexColor('#cbd5e1'), spaceAfter=10))

def _clean_val(val):

    if val is None:
        return "None"
    s = str(val).strip().replace('[', '').replace(']', '').strip()
    if not s or s.lower() in ('all', 'any', 'all types', 'all statuses', 'all recorded dates', 'all administrator roles', 'all action types', 'all administrators'):
        return "None"
    return s

def _build_summary_card(elements, param_items, metric_items, accent_color):

    styles = getSampleStyleSheet()

    card_text = ParagraphStyle(
        'CardText', parent=styles['Normal'],
        fontName='Helvetica', fontSize=8, leading=12,
        textColor=colors.HexColor('#334155')
    )

    left_html = f"<b>REPORT FILTER</b><br/>" + "<br/>".join(
        f"<font color='#64748b'>{label}:</font> <b>{_clean_val(val)}</b>" for label, val in param_items
    )

    right_html = f"<b>EXECUTIVE SUMMARY &amp; METRICS</b><br/>" + "<br/>".join(
        f"<font color='#64748b'>{label}:</font> <b>{val}</b>" for label, val in metric_items
    )

    card_data = [[
        Paragraph(left_html, card_text),
        Paragraph(right_html, card_text)
    ]]

    card_table = Table(card_data, colWidths=[260, 263])
    card_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fafc')),
        ('BOX', (0, 0), (-1, -1), 0.8, colors.HexColor('#e2e8f0')),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
        ('LEFTPADDING', (0, 0), (0, -1), 12),
        ('RIGHTPADDING', (0, 0), (0, -1), 10),
        ('LEFTPADDING', (1, 0), (1, -1), 12),
        ('RIGHTPADDING', (1, 0), (1, -1), 10),
    ]))

    elements.append(card_table)
    elements.append(Spacer(1, 12))

class ReportService:

    @staticmethod
    def generate_lost_found_pdf(filters):

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=34, bottomMargin=46)

        start_date = (filters.get('start_date') or '').strip()
        end_date = (filters.get('end_date') or '').strip()
        item_type = (filters.get('item_type') or 'All').strip()
        status = (filters.get('status') or 'All').strip()
        category = (filters.get('category') or 'All').strip()

        query = LostFoundItem.query
        if item_type and item_type.lower() != 'all':
            query = query.filter(LostFoundItem.item_type == item_type.capitalize())
        if status and status.lower() != 'all':
            query = query.filter(func.lower(LostFoundItem.status) == status.lower())
        if category and category.lower() != 'all':
            query = query.filter(LostFoundItem.category.ilike(f"%{category}%"))
        if start_date:
            parsed_s = _parse_date(start_date)
            if parsed_s:
                query = query.filter(func.str_to_date(LostFoundItem.date_reported, '%Y-%m-%d') >= parsed_s)
        if end_date:
            parsed_e = _parse_date(end_date)
            if parsed_e:
                query = query.filter(func.str_to_date(LostFoundItem.date_reported, '%Y-%m-%d') <= parsed_e)

        db_items = query.order_by(LostFoundItem.created_at.desc(), LostFoundItem.item_id.desc()).all()
        items = [i.to_dict() for i in db_items]

        elements = []
        styles = getSampleStyleSheet()

        accent_color = '#4f46e5'

        _build_logo_header(
            elements,
            "Lost &amp; Found Management Audit Report",
            f"Official System Audit Record &nbsp;|&nbsp; Generated on {myt_now().strftime('%Y-%m-%d %H:%M:%S')}",
            accent_color
        )

        total_count = len(items)
        lost_count = sum(1 for i in items if i.get('item_type') == 'Lost')
        found_count = sum(1 for i in items if i.get('item_type') == 'Found')
        pending_count = sum(1 for i in items if (i.get('status') or '').lower() == 'pending')
        potential_count = sum(1 for i in items if 'potential' in (i.get('status') or '').lower())
        matched_count = sum(1 for i in items if (i.get('status') or '').lower() == 'matched')
        claimed_count = sum(1 for i in items if (i.get('status') or '').lower() == 'claimed')

        date_display = f"{start_date} to {end_date}" if (start_date and end_date) else (
            f"From {start_date}" if start_date else (f"Up to {end_date}" if end_date else "None")
        )

        param_items = [
            ("Date Range", date_display),
            ("Item Type", item_type),
            ("Status", status),
            ("Category", category)
        ]

        metric_items = [
            ("Total Records", f"{total_count} items"),
            ("Type Breakdown", f"Lost: {lost_count} &nbsp;•&nbsp; Found: {found_count}"),
            ("Status Breakdown", f"Pending: {pending_count} &nbsp;•&nbsp; Potential: {potential_count} &nbsp;•&nbsp; Matched: {matched_count} &nbsp;•&nbsp; Claimed: {claimed_count}")
        ]

        _build_summary_card(elements, param_items, metric_items, accent_color)

        table_header_style = ParagraphStyle(
            'LFTableHeader', parent=styles['Normal'], fontName='Helvetica-Bold',
            fontSize=8, leading=10, textColor=colors.white
        )
        table_cell_style = ParagraphStyle(
            'LFTableCell', parent=styles['Normal'], fontName='Helvetica',
            fontSize=7.5, leading=10.5, textColor=colors.HexColor('#1e293b')
        )

        table_data = [[
            Paragraph("<b>LF ID</b>", table_header_style),
            Paragraph("<b>Type</b>", table_header_style),
            Paragraph("<b>Title &amp; Category</b>", table_header_style),
            Paragraph("<b>Location</b>", table_header_style),
            Paragraph("<b>Date Reported</b>", table_header_style),
            Paragraph("<b>Status</b>", table_header_style),
            Paragraph("<b>Reporter &amp; Email</b>", table_header_style)
        ]]

        for item in items:
            raw_id = str(item.get('id') or item.get('item_id') or '')
            lf_id = raw_id if raw_id.startswith('LF') else f"LF{int(raw_id):08d}"
            rep_name = item.get('reporter_name') or item.get('user_name') or 'Unknown'
            rep_email = item.get('reporter_email') or item.get('user_email') or 'N/A'

            itype = item.get('item_type') or 'Lost'
            type_color = '#e11d48' if itype == 'Lost' else '#059669'

            istatus = item.get('status') or 'Pending'
            istatus_low = istatus.lower()
            if istatus_low == 'pending':
                status_color = '#d97706'
            elif 'owner' in istatus_low:
                status_color = '#7c3aed'
            elif 'potential' in istatus_low:
                status_color = '#0284c7'
            elif istatus_low == 'matched':
                status_color = '#4f46e5'
            else:
                status_color = '#059669'

            table_data.append([
                Paragraph(f"<b>{lf_id}</b>", table_cell_style),
                Paragraph(f"<font color='{type_color}'><b>{itype}</b></font>", table_cell_style),
                Paragraph(f"<b>{item.get('title', 'Untitled')}</b><br/><font color='#64748b'>{item.get('category', 'General')}</font>", table_cell_style),
                Paragraph(item.get('location') or 'Campus', table_cell_style),
                Paragraph(item.get('date_reported') or 'N/A', table_cell_style),
                Paragraph(f"<font color='{status_color}'><b>{istatus}</b></font>", table_cell_style),
                Paragraph(f"<b>{rep_name}</b><br/><font color='#64748b'>{rep_email}</font>", table_cell_style)
            ])

        col_widths = [52, 48, 125, 85, 65, 55, 93]
        data_table = Table(table_data, colWidths=col_widths, repeatRows=1)
        data_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1e1b4b')),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('BOX', (0, 0), (-1, -1), 1, colors.HexColor('#cbd5e1')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
            ('TOPPADDING', (0, 0), (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ('LEFTPADDING', (0, 0), (-1, -1), 6),
            ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ]))

        elements.append(data_table)
        doc.build(elements, canvasmaker=NumberedCanvas)
        buffer.seek(0)
        return buffer.getvalue()

    @staticmethod
    def generate_replacement_pdf(filters):

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=34, bottomMargin=46)

        start_date = (filters.get('start_date') or '').strip()
        end_date = (filters.get('end_date') or '').strip()
        status = (filters.get('status') or 'All').strip()
        search = (filters.get('search') or '').strip()

        query = ReplacementClassRequest.query
        if status and status.lower() != 'all':
            query = query.filter(func.lower(ReplacementClassRequest.status) == status.lower())
        if search:
            query = query.filter(
                db.or_(
                    ReplacementClassRequest.course_code.ilike(f"%{search}%"),
                    ReplacementClassRequest.course_name.ilike(f"%{search}%"),
                    ReplacementClassRequest.staff_name.ilike(f"%{search}%")
                )
            )
        if start_date:
            parsed_start = _parse_date(start_date)
            if parsed_start:
                query = query.filter(
                    db.or_(
                        func.str_to_date(ReplacementClassRequest.original_date, '%Y-%m-%d') >= parsed_start,
                        func.str_to_date(ReplacementClassRequest.replacement_date, '%Y-%m-%d') >= parsed_start
                    )
                )
        if end_date:
            parsed_end = _parse_date(end_date)
            if parsed_end:
                query = query.filter(
                    db.or_(
                        func.str_to_date(ReplacementClassRequest.original_date, '%Y-%m-%d') <= parsed_end,
                        func.str_to_date(ReplacementClassRequest.replacement_date, '%Y-%m-%d') <= parsed_end
                    )
                )

        db_requests = query.order_by(ReplacementClassRequest.created_at.desc(), ReplacementClassRequest.request_id.desc()).all()
        requests = [r.to_dict() for r in db_requests]

        elements = []
        styles = getSampleStyleSheet()

        accent_color = '#0891b2'

        _build_logo_header(
            elements,
            "Replacement Class Requests Audit Report",
            f"Academic Administration Audit Record &nbsp;|&nbsp; Generated on {myt_now().strftime('%Y-%m-%d %H:%M:%S')}",
            accent_color
        )

        total_count = len(requests)
        pending_count = sum(1 for r in requests if (r.get('status') or '').lower() == 'pending')
        approved_count = sum(1 for r in requests if (r.get('status') or '').lower() == 'approved')
        rejected_count = sum(1 for r in requests if (r.get('status') or '').lower() == 'rejected')
        cancelled_count = sum(1 for r in requests if (r.get('status') or '').lower() in ('cancelled', 'canceled'))

        date_display = f"{start_date} to {end_date}" if (start_date and end_date) else (
            f"From {start_date}" if start_date else (f"Up to {end_date}" if end_date else "None")
        )

        param_items = [
            ("Date Range", date_display),
            ("Status", status),
            ("Search Keyword", search or "None")
        ]

        metric_items = [
            ("Total Requests", f"{total_count} applications"),
            ("Status Breakdown", f"Approved: {approved_count} &nbsp;•&nbsp; Pending: {pending_count} &nbsp;•&nbsp; Rejected: {rejected_count} &nbsp;•&nbsp; Cancelled: {cancelled_count}"),
            ("Approval Rate", f"{round((approved_count / total_count * 100), 1)}%" if total_count > 0 else "N/A")
        ]

        _build_summary_card(elements, param_items, metric_items, accent_color)

        table_header_style = ParagraphStyle(
            'RepTableHeader', parent=styles['Normal'], fontName='Helvetica-Bold',
            fontSize=8, leading=10, textColor=colors.white
        )
        table_cell_style = ParagraphStyle(
            'RepTableCell', parent=styles['Normal'], fontName='Helvetica',
            fontSize=7.5, leading=10.5, textColor=colors.HexColor('#1e293b')
        )

        table_data = [[
            Paragraph("<b>Req ID</b>", table_header_style),
            Paragraph("<b>Course &amp; Lecturer</b>", table_header_style),
            Paragraph("<b>Original Schedule</b>", table_header_style),
            Paragraph("<b>Proposed Schedule</b>", table_header_style),
            Paragraph("<b>Venue</b>", table_header_style),
            Paragraph("<b>Status</b>", table_header_style),
            Paragraph("<b>Reviewed By</b>", table_header_style)
        ]]

        for r in requests:
            raw_id = str(r.get('id') or r.get('request_id') or '')
            req_id = raw_id if raw_id.startswith('REQ') else f"REQ{int(raw_id):07d}"

            rstatus = r.get('status') or 'Pending'
            rstatus_low = rstatus.lower()
            if rstatus_low == 'approved':
                status_color = '#15803d'
            elif rstatus_low == 'rejected':
                status_color = '#b91c1c'
            elif rstatus_low in ('cancelled', 'canceled'):
                status_color = '#64748b'
            else:
                status_color = '#d97706'

            table_data.append([
                Paragraph(f"<b>{req_id}</b>", table_cell_style),
                Paragraph(f"<b>{r.get('course_code', '')}</b><br/>{r.get('staff_name', 'Unknown')}", table_cell_style),
                Paragraph(f"{r.get('original_date', 'N/A')}<br/><font color='#64748b'>{r.get('original_time', '')}</font>", table_cell_style),
                Paragraph(f"<b>{r.get('replacement_date', 'N/A')}</b><br/><font color='#0891b2'>{r.get('replacement_time', '')}</font>", table_cell_style),
                Paragraph(r.get('venue') or 'TBA', table_cell_style),
                Paragraph(f"<font color='{status_color}'><b>{rstatus}</b></font>", table_cell_style),
                Paragraph(r.get('reviewed_by') or 'Unreviewed', table_cell_style)
            ])

        col_widths = [52, 115, 88, 88, 65, 50, 65]
        data_table = Table(table_data, colWidths=col_widths, repeatRows=1)
        data_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0e7490')),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('BOX', (0, 0), (-1, -1), 1, colors.HexColor('#cbd5e1')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
            ('TOPPADDING', (0, 0), (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ('LEFTPADDING', (0, 0), (-1, -1), 6),
            ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ]))

        elements.append(data_table)
        doc.build(elements, canvasmaker=NumberedCanvas)
        buffer.seek(0)
        return buffer.getvalue()

    @staticmethod
    def generate_activity_logs_pdf(filters):

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=34, bottomMargin=46)

        start_date = (filters.get('start_date') or '').strip()
        end_date = (filters.get('end_date') or '').strip()
        role = (filters.get('role') or 'All').strip()
        admin_name = (filters.get('admin_name') or '').strip()
        action_type = (filters.get('action_type') or 'All').strip()
        search = (filters.get('search') or '').strip()

        query = AdminActivityLog.query
        if role and role.lower() != 'all':
            query = query.filter(AdminActivityLog.admin_role.ilike(f"%{role}%"))
        if admin_name:
            query = query.filter(AdminActivityLog.admin_name.ilike(f"%{admin_name}%"))
        if action_type and action_type.lower() != 'all':
            query = query.filter(AdminActivityLog.action_type.ilike(f"%{action_type}%"))
        if search:
            query = query.filter(
                db.or_(
                    AdminActivityLog.description.ilike(f"%{search}%"),
                    AdminActivityLog.admin_name.ilike(f"%{search}%"),
                    AdminActivityLog.action_type.ilike(f"%{search}%")
                )
            )
        if start_date:
            dt_start = _parse_date(start_date)
            if dt_start:
                query = query.filter(AdminActivityLog.created_at >= myt_to_utc_naive(dt_start, is_end_of_day=False))
        if end_date:
            dt_end = _parse_date(end_date)
            if dt_end:
                query = query.filter(AdminActivityLog.created_at <= myt_to_utc_naive(dt_end, is_end_of_day=True))

        db_logs = query.order_by(AdminActivityLog.created_at.desc(), AdminActivityLog.log_id.desc()).all()
        logs = [l.to_dict() for l in db_logs]

        elements = []
        styles = getSampleStyleSheet()

        accent_color = '#7c3aed'

        _build_logo_header(
            elements,
            "Administrative Activity Logs Audit Report",
            f"Comprehensive Security &amp; Operations Audit &nbsp;|&nbsp; Generated on {myt_now().strftime('%Y-%m-%d %H:%M:%S')}",
            accent_color
        )

        total_count = len(logs)
        super_admin_count = sum(1 for l in logs if l.get('admin_role') == 'Super Admin')
        admin_count = sum(1 for l in logs if l.get('admin_role') == 'Admin')

        date_display = f"{start_date} to {end_date}" if (start_date and end_date) else (
            f"From {start_date}" if start_date else (f"Up to {end_date}" if end_date else "None")
        )

        param_items = [
            ("Date Range", date_display),
            ("Target Role", role),
            ("Administrator", admin_name or "None"),
            ("Action Type", action_type),
            ("Search Keyword", search or "None")
        ]

        metric_items = [
            ("Total Actions Logged", f"{total_count} records"),
            ("Super Admin Actions", f"{super_admin_count}"),
            ("Admin Actions", f"{admin_count}")
        ]

        _build_summary_card(elements, param_items, metric_items, accent_color)

        table_header_style = ParagraphStyle(
            'LogTableHeader', parent=styles['Normal'], fontName='Helvetica-Bold',
            fontSize=8, leading=10, textColor=colors.white
        )
        table_cell_style = ParagraphStyle(
            'LogTableCell', parent=styles['Normal'], fontName='Helvetica',
            fontSize=7.2, leading=9.8, textColor=colors.HexColor('#1e293b')
        )

        table_data = [[
            Paragraph("<b>Log ID</b>", table_header_style),
            Paragraph("<b>Timestamp</b>", table_header_style),
            Paragraph("<b>Administrator &amp; Role</b>", table_header_style),
            Paragraph("<b>Action Type</b>", table_header_style),
            Paragraph("<b>Action Details</b>", table_header_style)
        ]]

        for l in logs:
            log_id = _format_log_id(l.get('log_id') or l.get('id'))
            table_data.append([
                Paragraph(f"<b>{log_id}</b>", table_cell_style),
                Paragraph(l.get('created_at', 'N/A'), table_cell_style),
                Paragraph(f"<b>{l.get('admin_name', 'Unknown')}</b><br/><font color='#64748b'>{l.get('admin_role', 'Admin')}</font>", table_cell_style),
                Paragraph(f"<font color='#6d28d9'><b>{l.get('action_type', '')}</b></font>", table_cell_style),
                Paragraph(l.get('description', ''), table_cell_style)
            ])

        col_widths = [62, 85, 105, 85, 186]
        data_table = Table(table_data, colWidths=col_widths, repeatRows=1)
        data_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#3b0764')),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('BOX', (0, 0), (-1, -1), 1, colors.HexColor('#cbd5e1')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
            ('TOPPADDING', (0, 0), (-1, -1), 4.5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 4.5),
            ('LEFTPADDING', (0, 0), (-1, -1), 5.5),
            ('RIGHTPADDING', (0, 0), (-1, -1), 5.5),
        ]))

        elements.append(data_table)
        doc.build(elements, canvasmaker=NumberedCanvas)
        buffer.seek(0)
        return buffer.getvalue()
