from flask import request, Response, jsonify, session
from services.report_service import ReportService
from services.activity_log_service import ActivityLogService
from datetime import datetime, timedelta
from utils.timezone import myt_now, myt_to_utc_naive
from sqlalchemy import func

class ReportController:

    @staticmethod
    def export_lost_found_pdf():
        try:
            filters = {
                'start_date': request.args.get('start_date', '').strip(),
                'end_date': request.args.get('end_date', '').strip(),
                'item_type': request.args.get('item_type', '').strip(),
                'status': request.args.get('status', '').strip(),
                'category': request.args.get('category', '').strip()
            }

            pdf_bytes = ReportService.generate_lost_found_pdf(filters)

            ActivityLogService.log_action(
                session.get('user_name', 'Super Administrator'),
                'SYSTEM_EXPORT',
                "Exported Lost & Found Management PDF Report.",
                admin_role=session.get('user_role', 'Super Admin'),
                user_id=session.get('user_id')
            )

            filename = f"Lost_Found_Management_Report_{request.args.get('start_date', 'all')}_to_{request.args.get('end_date', 'all')}.pdf"

            return Response(
                pdf_bytes,
                mimetype='application/pdf',
                headers={
                    'Content-Disposition': f'attachment; filename="{filename}"',
                    'Content-Type': 'application/pdf'
                }
            )
        except Exception as e:
            return jsonify({'success': False, 'message': f"PDF generation error: {str(e)}"}), 500

    @staticmethod
    def count_lost_found():
        try:
            from models.lost_found import LostFoundItem
            from services.report_service import _parse_date
            item_type = request.args.get('item_type', '').strip()
            status = request.args.get('status', '').strip()
            category = request.args.get('category', '').strip()
            start_date = request.args.get('start_date', '').strip()
            end_date = request.args.get('end_date', '').strip()
            query = LostFoundItem.query
            if item_type and item_type.lower() != 'all':
                query = query.filter(LostFoundItem.item_type == item_type.capitalize())
            if status and status.lower() != 'all':
                query = query.filter(func.lower(LostFoundItem.status) == status.lower())
            if category and category.lower() != 'all':
                query = query.filter(LostFoundItem.category.ilike(f"%{category}%"))
            if start_date:
                query = query.filter(
                    func.str_to_date(LostFoundItem.date_reported, '%Y-%m-%d') >= _parse_date(start_date)
                )
            if end_date:
                query = query.filter(
                    func.str_to_date(LostFoundItem.date_reported, '%Y-%m-%d') <= _parse_date(end_date)
                )
            return jsonify({'count': query.count()}), 200
        except Exception as e:
            return jsonify({'count': 0, 'error': str(e)}), 500

    @staticmethod
    def export_replacement_pdf():
        try:
            filters = {
                'start_date': request.args.get('start_date', '').strip(),
                'end_date': request.args.get('end_date', '').strip(),
                'status': request.args.get('status', '').strip(),
                'search': request.args.get('search', '').strip()
            }

            pdf_bytes = ReportService.generate_replacement_pdf(filters)

            ActivityLogService.log_action(
                session.get('user_name', 'Super Administrator'),
                'SYSTEM_EXPORT',
                "Exported Replacement Class Request PDF Report.",
                admin_role=session.get('user_role', 'Super Admin'),
                user_id=session.get('user_id')
            )

            filename = f"Replacement_Class_Request_Report_{request.args.get('start_date', 'all')}_to_{request.args.get('end_date', 'all')}.pdf"

            return Response(
                pdf_bytes,
                mimetype='application/pdf',
                headers={
                    'Content-Disposition': f'attachment; filename="{filename}"',
                    'Content-Type': 'application/pdf'
                }
            )
        except Exception as e:
            return jsonify({'success': False, 'message': f"PDF generation error: {str(e)}"}), 500

    @staticmethod
    def count_replacement():
        try:
            from models.replacement_class import ReplacementClassRequest
            from database.connection import db
            from services.report_service import _parse_date
            status = request.args.get('status', '').strip()
            search = request.args.get('search', '').strip()
            start_date = request.args.get('start_date', '').strip()
            end_date = request.args.get('end_date', '').strip()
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
                query = query.filter(
                    db.or_(
                        func.str_to_date(ReplacementClassRequest.original_date, '%Y-%m-%d') >= parsed_start,
                        func.str_to_date(ReplacementClassRequest.replacement_date, '%Y-%m-%d') >= parsed_start
                    )
                )
            if end_date:
                parsed_end = _parse_date(end_date)
                query = query.filter(
                    db.or_(
                        func.str_to_date(ReplacementClassRequest.original_date, '%Y-%m-%d') <= parsed_end,
                        func.str_to_date(ReplacementClassRequest.replacement_date, '%Y-%m-%d') <= parsed_end
                    )
                )
            return jsonify({'count': query.count()}), 200
        except Exception as e:
            return jsonify({'count': 0, 'error': str(e)}), 500

    @staticmethod
    def export_activity_logs_pdf():
        try:
            filters = {
                'start_date': request.args.get('start_date', '').strip(),
                'end_date': request.args.get('end_date', '').strip(),
                'role': request.args.get('role', '').strip(),
                'admin_name': request.args.get('admin_name', '').strip(),
                'action_type': request.args.get('action_type', '').strip(),
                'search': request.args.get('search', '').strip()
            }

            pdf_bytes = ReportService.generate_activity_logs_pdf(filters)

            ActivityLogService.log_action(
                session.get('user_name', 'Super Administrator'),
                'SYSTEM_EXPORT',
                "Exported Administrative Activity Logs Audit PDF Report.",
                admin_role=session.get('user_role', 'Super Admin'),
                user_id=session.get('user_id')
            )

            filename = f"Activity_Logs_Audit_Report_{request.args.get('start_date', 'all')}_to_{request.args.get('end_date', 'all')}.pdf"

            return Response(
                pdf_bytes,
                mimetype='application/pdf',
                headers={
                    'Content-Disposition': f'attachment; filename="{filename}"',
                    'Content-Type': 'application/pdf'
                }
            )
        except Exception as e:
            return jsonify({'success': False, 'message': f"PDF generation error: {str(e)}"}), 500

    @staticmethod
    def count_activity_logs():
        try:
            from models.activity_log import AdminActivityLog
            from database.connection import db
            from services.report_service import _parse_date
            role = request.args.get('role', '').strip()
            admin_name = request.args.get('admin_name', '').strip()
            action_type = request.args.get('action_type', '').strip()
            search = request.args.get('search', '').strip()
            start_date = request.args.get('start_date', '').strip()
            end_date = request.args.get('end_date', '').strip()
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
            return jsonify({'count': query.count()}), 200
        except Exception as e:
            return jsonify({'count': 0, 'error': str(e)}), 500

    @staticmethod
    def _is_super_admin_session():
        role = str(session.get('user_role') or session.get('role') or '').strip().lower()
        perms = str(session.get('permissions') or '').strip().upper()
        if 'super' in role or perms == 'SUPERADMIN_ACCESS' or 'ALL_PERMISSIONS' in perms or 'USER_MANAGEMENT' in perms:
            return True
        user_id = session.get('user_id')
        if user_id:
            try:
                from models.user import User
                u = User.query.get(str(user_id))
                if u:
                    u_role = str(u.role or '').strip().lower()
                    u_perm = str(u.permissions or '').strip().upper()
                    if 'super' in u_role or u_perm == 'SUPERADMIN_ACCESS' or 'ALL_PERMISSIONS' in u_perm or 'USER_MANAGEMENT' in u_perm:
                        return True
            except Exception:
                pass
        return False

    @staticmethod
    def _is_super_admin_only_action(action_type):
        act = str(action_type or '').strip().upper()
        return act.startswith('USER_') or act.startswith('REPORT_') or act == 'SYSTEM_EXPORT'

    @staticmethod
    def get_activity_logs():
        try:
            logs = ActivityLogService.get_all_logs()
            if not ReportController._is_super_admin_session():
                logs = [l for l in logs if not ReportController._is_super_admin_only_action(l.get('action_type'))]
            today_str = myt_now().strftime('%Y-%m-%d')
            today_logs = [log for log in logs if str(log.get('created_at', '')).startswith(today_str)]
            return jsonify({
                'success': True,
                'logs': logs,
                'today_count': len(today_logs) if today_logs else len(logs)
            }), 200
        except Exception as e:
            return jsonify({'success': False, 'logs': [], 'today_count': 0, 'error': str(e)}), 500

    @staticmethod
    def get_dashboard_overview():
        try:
            from models.activity_log import AdminActivityLog
            from models.forum import ForumPost
            from models.replacement_class import ReplacementClassRequest
            from models.lost_found import LostFoundItem
            from models.user import User
            from database.connection import db

            now_myt = myt_now()
            today_date_str = now_myt.strftime('%Y-%m-%d')
            today_start_utc = myt_to_utc_naive(datetime.strptime(today_date_str, '%Y-%m-%d'), is_end_of_day=False)
            today_end_utc = myt_to_utc_naive(datetime.strptime(today_date_str, '%Y-%m-%d'), is_end_of_day=True)

            today_logs_count = AdminActivityLog.query.filter(
                AdminActivityLog.created_at >= today_start_utc,
                AdminActivityLog.created_at <= today_end_utc
            ).count()

            today_posts_count = ForumPost.query.filter(
                ForumPost.created_at >= today_start_utc,
                ForumPost.created_at <= today_end_utc
            ).count()

            today_replacement_count = ReplacementClassRequest.query.filter(
                ReplacementClassRequest.created_at >= today_start_utc,
                ReplacementClassRequest.created_at <= today_end_utc
            ).count() if hasattr(ReplacementClassRequest, 'created_at') else ReplacementClassRequest.query.filter(
                ReplacementClassRequest.status == 'Pending'
            ).count() if hasattr(ReplacementClassRequest, 'created_at') else ReplacementClassRequest.query.filter(
                ReplacementClassRequest.status == 'Pending'
            ).count()

            # Today new users
            try:
                today_new_users = User.query.filter(
                    User.created_at >= today_start_utc,
                    User.created_at <= today_end_utc
                ).count()
            except Exception:
                today_new_users = 0

            # Today leave applications
            try:
                from models.leave_application import LeaveApplication
                today_leave_count = LeaveApplication.query.filter(
                    LeaveApplication.created_at >= today_start_utc,
                    LeaveApplication.created_at <= today_end_utc
                ).count()
            except Exception:
                today_leave_count = 0

            today_lost_count = LostFoundItem.query.filter(
                LostFoundItem.item_type == 'Lost',
                db.or_(
                    LostFoundItem.date_reported == today_date_str,
                    db.and_(LostFoundItem.created_at >= today_start_utc, LostFoundItem.created_at <= today_end_utc)
                )
            ).count()

            today_found_count = LostFoundItem.query.filter(
                LostFoundItem.item_type == 'Found',
                db.or_(
                    LostFoundItem.date_reported == today_date_str,
                    db.and_(LostFoundItem.created_at >= today_start_utc, LostFoundItem.created_at <= today_end_utc)
                )
            ).count()

            today_lf_total = today_lost_count + today_found_count

            month_names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
            past_7_days = []
            for i in range(6, -1, -1):
                day_dt = now_myt - timedelta(days=i)
                d_str = day_dt.strftime('%Y-%m-%d')
                disp = 'Today' if i == 0 else f"{month_names[day_dt.month - 1]} {day_dt.day:02d}"
                past_7_days.append({
                    'date_str': d_str,
                    'display': disp,
                    'start_utc': myt_to_utc_naive(datetime.strptime(d_str, '%Y-%m-%d'), is_end_of_day=False),
                    'end_utc': myt_to_utc_naive(datetime.strptime(d_str, '%Y-%m-%d'), is_end_of_day=True)
                })

            forum_7d_counts = []
            lost_7d_counts = []
            found_7d_counts = []

            for day in past_7_days:
                f_c = ForumPost.query.filter(
                    ForumPost.created_at >= day['start_utc'],
                    ForumPost.created_at <= day['end_utc']
                ).count()
                forum_7d_counts.append(f_c)

                l_c = LostFoundItem.query.filter(
                    LostFoundItem.item_type == 'Lost',
                    db.or_(
                        LostFoundItem.date_reported == day['date_str'],
                        db.and_(LostFoundItem.created_at >= day['start_utc'], LostFoundItem.created_at <= day['end_utc'])
                    )
                ).count()
                lost_7d_counts.append(l_c)

                fnd_c = LostFoundItem.query.filter(
                    LostFoundItem.item_type == 'Found',
                    db.or_(
                        LostFoundItem.date_reported == day['date_str'],
                        db.and_(LostFoundItem.created_at >= day['start_utc'], LostFoundItem.created_at <= day['end_utc'])
                    )
                ).count()
                found_7d_counts.append(fnd_c)

            recent_logs = AdminActivityLog.query.filter(
                AdminActivityLog.created_at >= today_start_utc,
                AdminActivityLog.created_at <= today_end_utc
            ).order_by(AdminActivityLog.created_at.desc()).all()

            is_super = ReportController._is_super_admin_session()
            if not is_super:
                recent_logs = [l for l in recent_logs if not ReportController._is_super_admin_only_action(l.action_type)]
                today_logs_count = len(recent_logs)

            if not recent_logs:
                fallback_logs = AdminActivityLog.query.order_by(AdminActivityLog.created_at.desc()).all()
                if not is_super:
                    fallback_logs = [l for l in fallback_logs if not ReportController._is_super_admin_only_action(l.action_type)]
                recent_logs = fallback_logs

            recent_logs_data = [log.to_dict() for log in recent_logs]

            return jsonify({
                'success': True,
                'today_date': today_date_str,
                'kpi': {
                    'activity_count': today_logs_count,
                    'forum_count': today_posts_count,
                    'replacement_count': today_replacement_count,
                    'new_users_count': today_new_users,
                    'leave_count': today_leave_count,
                    'lost_found_total': today_lf_total,
                    'lost_count': today_lost_count,
                    'found_count': today_found_count
                },
                'charts': {
                    'labels': [d['display'] for d in past_7_days],
                    'forum': forum_7d_counts,
                    'lost': lost_7d_counts,
                    'found': found_7d_counts,
                    'forum_total': sum(forum_7d_counts)
                },
                'recent_activities': recent_logs_data
            }), 200
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)}), 500
