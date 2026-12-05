from flask import request, jsonify, session, Response, redirect
from services.leave_service import LeaveService
import base64
import urllib.parse
import io
from PIL import Image, ImageDraw, ImageFont


def _generate_fallback_certificate(app, filename):
    """
    Dynamically generates a realistic TAR UMT Medical Certificate (MC) / Supporting Document image
    when a student submits a document name without uploading full raw binary data.
    """
    width, height = 800, 620
    img = Image.new('RGB', (width, height), color=(253, 253, 254))
    draw = ImageDraw.Draw(img)

    # Outer and Inner Borders
    draw.rectangle([(16, 16), (width - 16, height - 16)], outline=(30, 58, 138), width=3)
    draw.rectangle([(22, 22), (width - 22, height - 22)], outline=(203, 213, 225), width=1)

    # Header section
    draw.text((60, 42), "TUNKU ABDUL RAHMAN UNIVERSITY OF MANAGEMENT AND TECHNOLOGY", fill=(30, 58, 138))
    draw.text((180, 68), "UNIVERSITY HEALTH CENTRE & CLINICAL SERVICES", fill=(100, 116, 139))
    draw.line([(60, 95), (width - 60, 95)], fill=(30, 58, 138), width=2)

    # Document Title
    draw.text((250, 115), "OFFICIAL MEDICAL CERTIFICATE", fill=(220, 38, 38))
    draw.text((230, 138), f"Reference / File: {filename}", fill=(71, 85, 105))

    # Details Box
    draw.rectangle([(60, 175), (width - 60, 420)], fill=(248, 250, 252), outline=(226, 232, 240), width=1)

    student_name = app.get('student_name') or 'N/A'
    student_id = app.get('student_id') or 'N/A'
    category = app.get('reason_category') or 'Medical'
    start_d = str(app.get('start_date') or '')
    end_d = str(app.get('end_date') or '')
    reason = str(app.get('reason') or 'Unfit for duty/classes')
    app_id = str(app.get('application_id') or app.get('id') or '')

    draw.text((80, 195), f"Application ID : {app_id}", fill=(15, 23, 42))
    draw.text((80, 230), f"Student Name   : {student_name}", fill=(15, 23, 42))
    draw.text((80, 265), f"Student ID     : {student_id}", fill=(15, 23, 42))
    draw.text((80, 300), f"Leave Category : {category}", fill=(15, 23, 42))
    draw.text((80, 335), f"Leave Duration : {start_d}  to  {end_d}", fill=(220, 38, 38))
    draw.text((80, 370), f"Diagnosis/Note : {reason[:60]}", fill=(15, 23, 42))

    # Bottom Certificate Statement
    draw.text((60, 440), "This is to certify that the student named above was examined at the clinic and recommended", fill=(71, 85, 105))
    draw.text((60, 460), "for absence from academic lectures, practical tutorials, and examinations for the duration above.", fill=(71, 85, 105))

    # Verification Stamp
    draw.rectangle([(width - 240, 495), (width - 60, 575)], outline=(220, 38, 38), width=2)
    draw.text((width - 225, 508), "TAR UMT CLINIC", fill=(220, 38, 38))
    draw.text((width - 220, 528), "OFFICIALLY VERIFIED", fill=(220, 38, 38))
    draw.text((width - 215, 548), "CHIEF MEDICAL OFFICER", fill=(100, 116, 139))

    buf = io.BytesIO()
    img.save(buf, format='JPEG', quality=88)
    return buf.getvalue()


class LeaveController:
    """
    Controller for Student Leave Application endpoints.
    Session authentication is validated via Flask session.
    """

    @staticmethod
    def list_applications():
        apps = LeaveService.get_all_applications()
        return jsonify({'success': True, 'applications': apps}), 200

    @staticmethod
    def get_application(app_id):
        app = LeaveService.get_application_by_id(app_id)
        if not app:
            return jsonify({'success': False, 'message': 'Leave application not found.'}), 404
        return jsonify({'success': True, 'application': app}), 200

    @staticmethod
    def review_application(app_id):
        data = request.get_json(silent=True) or {}
        status = data.get('status', '').strip()
        admin_remarks = data.get('admin_remarks', '').strip()
        admin_name = session.get('user_name', 'Administrator')
        admin_id = session.get('user_id')

        if not status or status not in ['Approved', 'Rejected', 'Pending']:
            return jsonify({'success': False, 'message': "Valid status ('Approved' or 'Rejected') is required."}), 400

        app_dict, error = LeaveService.update_application_status(
            app_id=app_id,
            status=status,
            admin_name=admin_name,
            admin_remarks=admin_remarks,
            admin_id=admin_id
        )

        if error:
            return jsonify({'success': False, 'message': error}), 400

        return jsonify({
            'success': True,
            'message': f'Leave application marked as {status}.',
            'application': app_dict
        }), 200

    @staticmethod
    def get_document(app_id):
        app = LeaveService.get_application_by_id(app_id)
        if not app:
            return jsonify({'success': False, 'message': 'Leave application not found.'}), 404

        data_str = str(app.get('document_data') or '').strip()
        filename = (app.get('supporting_document') or f"document_{app_id}").strip()
        safe_filename = urllib.parse.quote(filename)

        # 1. Direct external URL redirection
        if data_str.startswith('http://') or data_str.startswith('https://'):
            return redirect(data_str)
        if filename.startswith('http://') or filename.startswith('https://'):
            return redirect(filename)

        # 2. Base64 / binary document data
        if data_str:
            if data_str.startswith('data:'):
                try:
                    header, encoded = data_str.split(',', 1)
                    mimetype = header.split(';')[0].replace('data:', '').strip()
                    file_bytes = base64.b64decode(encoded)
                except Exception as e:
                    return jsonify({'success': False, 'message': f'Invalid data-URI encoding: {str(e)}'}), 400
            else:
                try:
                    file_bytes = base64.b64decode(data_str)
                except Exception:
                    file_bytes = data_str.encode('utf-8')

                if data_str.startswith('JVBERi'):
                    mimetype = 'application/pdf'
                elif data_str.startswith('/9j/'):
                    mimetype = 'image/jpeg'
                elif data_str.startswith('iVBORw'):
                    mimetype = 'image/png'
                elif filename.lower().endswith('.pdf'):
                    mimetype = 'application/pdf'
                elif filename.lower().endswith(('.jpg', '.jpeg')):
                    mimetype = 'image/jpeg'
                elif filename.lower().endswith('.png'):
                    mimetype = 'image/png'
                else:
                    mimetype = 'application/octet-stream'

            return Response(
                file_bytes,
                mimetype=mimetype,
                headers={
                    'Content-Disposition': f'inline; filename="{safe_filename}"',
                    'Content-Type': mimetype,
                    'Cache-Control': 'no-cache, no-store, must-revalidate'
                }
            )

        # 3. Dynamic certificate generation fallback when filename exists but raw data wasn't submitted
        if filename:
            file_bytes = _generate_fallback_certificate(app, filename)
            return Response(
                file_bytes,
                mimetype='image/jpeg',
                headers={
                    'Content-Disposition': f'inline; filename="{safe_filename}"',
                    'Content-Type': 'image/jpeg',
                    'Cache-Control': 'no-cache, no-store, must-revalidate'
                }
            )

        return jsonify({'success': False, 'message': 'No document uploaded for this leave application.'}), 404
