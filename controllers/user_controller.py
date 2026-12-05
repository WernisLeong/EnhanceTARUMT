import io
from flask import request, jsonify, session, send_file, Response
from services.user_service import UserService

class UserController:

    @staticmethod
    def list_users():

        users = UserService.get_all_users()
        return jsonify({'success': True, 'users': users}), 200

    @staticmethod
    def get_user(user_id):
        user = UserService.get_user_by_id(user_id)
        if not user:
            return jsonify({'success': False, 'message': 'User not found.'}), 404
        return jsonify({'success': True, 'user': user}), 200

    @staticmethod
    def update_user(user_id):
        data = request.get_json() or {}
        op_name = session.get('user_name') or session.get('name')
        op_id = session.get('user_id')
        op_role = session.get('user_role') or session.get('role')
        user_dict, error = UserService.update_user_info(user_id, data, operator_name=op_name, operator_id=op_id, operator_role=op_role)
        if error:
            return jsonify({'success': False, 'message': error}), 400
        return jsonify({'success': True, 'message': 'User updated successfully.', 'user': user_dict}), 200

    @staticmethod
    def set_user_status(user_id):
        data = request.get_json() or {}
        status = data.get('status', '').strip()
        if not status:
            return jsonify({'success': False, 'message': 'Status parameter is required.'}), 400

        op_name = session.get('user_name') or session.get('name')
        op_id = session.get('user_id')
        op_role = session.get('user_role') or session.get('role')
        user_dict, error = UserService.toggle_user_status(user_id, status, operator_name=op_name, operator_id=op_id, operator_role=op_role)
        if error:
            return jsonify({'success': False, 'message': error}), 400

        action_word = "activated" if status == "active" else "deactivated"
        return jsonify({
            'success': True,
            'message': f'User account has been {action_word}.',
            'user': user_dict
        }), 200

    @staticmethod
    def create_user():
        data = request.get_json() or {}
        op_name = session.get('user_name') or session.get('name')
        op_id = session.get('user_id')
        op_role = session.get('user_role') or session.get('role')
        user_dict, error = UserService.create_user(data, operator_name=op_name, operator_id=op_id, operator_role=op_role)
        if error:
            return jsonify({'success': False, 'message': error}), 400

        notice = user_dict.get('email_notice', 'Account created successfully.')
        return jsonify({
            'success': True,
            'message': notice,
            'user': user_dict
        }), 201

    @staticmethod
    def download_import_template():
        import os
        from flask import current_app
        file_format = request.args.get('format', 'xlsx').lower()
        if file_format == 'csv':
            csv_content = "Full Name,Email Address,Role,Department / Faculty,Course / Programme,Study Year,Semester,Intake Batch,Tutorial Group,Password\n"
            return Response(
                csv_content,
                mimetype="text/csv; charset=utf-8",
                headers={"Content-disposition": "attachment; filename=tarumt_user_import_template.csv"}
            )

        static_file = os.path.join(current_app.root_path, 'static', 'templates', 'tarumt_user_import_template.xlsx')
        if os.path.exists(static_file):
            return send_file(
                static_file,
                mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                as_attachment=True,
                download_name="tarumt_user_import_template.xlsx"
            )

        file_bytes = UserService.generate_import_template('xlsx')
        return send_file(
            io.BytesIO(file_bytes),
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            as_attachment=True,
            download_name="tarumt_user_import_template.xlsx"
        )

    @staticmethod
    def import_users():
        if 'file' not in request.files:
            return jsonify({'success': False, 'message': 'No file uploaded. Please select an Excel (.xlsx) or CSV file.'}), 400

        uploaded_file = request.files['file']
        if not uploaded_file or not uploaded_file.filename:
            return jsonify({'success': False, 'message': 'No file selected. Please choose a file to import.'}), 400

        try:
            op_name = session.get('user_name') or session.get('name')
            op_id = session.get('user_id')
            op_role = session.get('user_role') or session.get('role')
            summary, error = UserService.batch_import_users(
                uploaded_file,
                operator_name=op_name,
                operator_id=op_id,
                operator_role=op_role
            )
            if error:
                return jsonify({'success': False, 'message': error}), 400

            return jsonify({
                'success': True,
                'data': summary,
                'message': summary['message']
            }), 200
        except Exception as e:
            return jsonify({'success': False, 'message': f'Server error processing user import: {str(e)}'}), 500
