from flask import request, jsonify, session
from services.replacement_service import ReplacementService

class ReplacementController:

    @staticmethod
    def list_requests():
        requests = ReplacementService.get_all_requests()
        return jsonify({'success': True, 'requests': requests}), 200

    @staticmethod
    def get_request(request_id):
        req = ReplacementService.get_request_by_id(request_id)
        if not req:
            return jsonify({'success': False, 'message': 'Replacement class request not found.'}), 404
        return jsonify({'success': True, 'request': req}), 200

    @staticmethod
    def review_request(request_id):
        data = request.get_json() or {}
        status = data.get('status', '').strip()
        remarks = data.get('remarks', '').strip()
        admin_name = session.get('user_name', 'Administrator')
        admin_id = session.get('user_id')

        if not status or status not in ['Approved', 'Rejected', 'Pending']:
            return jsonify({'success': False, 'message': 'Valid status (Approved or Rejected) is required.'}), 400

        if status == 'Approved':
            conflict = ReplacementService.check_conflict(request_id)
            if conflict:
                return jsonify({
                    'success': False,
                    'message': conflict['message'],
                    'conflict': conflict
                }), 400

        req_dict, error = ReplacementService.update_request_status(request_id, status, admin_name, remarks, admin_id=admin_id)
        if error:
            return jsonify({'success': False, 'message': error}), 400

        return jsonify({
            'success': True,
            'message': f'Replacement class request marked as {status}.',
            'request': req_dict
        }), 200

    @staticmethod
    def get_conflict(request_id):
        conflict = ReplacementService.check_conflict(request_id)
        return jsonify({
            'success': True,
            'has_conflict': conflict is not None,
            'conflict': conflict
        }), 200

    @staticmethod
    def get_document(request_id):
        import base64
        import urllib.parse
        from flask import Response, redirect
        from models.replacement_class import ReplacementClassRequest

        req = ReplacementClassRequest.query.get(request_id)
        if not req and str(request_id).isdigit():
            req = ReplacementClassRequest.query.get(f"REQ{int(request_id):07d}")

        if not req:
            return jsonify({'success': False, 'message': 'Replacement class request not found.'}), 404

        data_str = str(req.document_data or '').strip()
        filename = req.supporting_document or req.pdf_document or f"document_{req.request_id}.pdf"
        safe_filename = urllib.parse.quote(filename)

        if data_str:
            # Handle data-URI: data:application/pdf;base64,...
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

                # Detect MIME type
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

        if req.document_url and (req.document_url.startswith('http://') or req.document_url.startswith('https://')):
            return redirect(req.document_url)

        return jsonify({'success': False, 'message': 'No document uploaded for this replacement request.'}), 404
