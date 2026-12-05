from flask import request, jsonify, session, current_app
from services.auth_service import AuthService
from config import Config

class AuthController:

    @staticmethod
    def login():
        data = request.get_json() or {}

        id_token = data.get('id_token', '').strip()
        if not id_token:
            auth_header = request.headers.get('Authorization', '')
            if auth_header.startswith('Bearer '):
                id_token = auth_header.split('Bearer ')[1].strip()

        if not id_token:
            return jsonify({'success': False, 'message': 'Firebase ID Token is required for authentication.'}), 400

        user_dict, error = AuthService.authenticate_with_firebase_token(id_token)
        if error:
            status_code = 403 if 'Access Denied' in error or 'deactivated' in error else 401
            return jsonify({'success': False, 'message': error}), status_code

        session['user_id'] = user_dict['user_id']
        session['user_role'] = user_dict['role']
        session['user_permissions'] = user_dict.get('permissions')
        session['user_name'] = user_dict['name']
        session['user_email'] = user_dict.get('email')
        session['firebase_uid'] = user_dict.get('firebase_uid')

        return jsonify({
            'success': True,
            'message': 'Login successful via Firebase Authentication.',
            'user': user_dict
        }), 200

    @staticmethod
    def logout():
        session.clear()
        return jsonify({'success': True, 'message': 'Logged out successfully.'}), 200

    @staticmethod
    def get_current_user():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Not authenticated.'}), 401

        from services.user_service import UserService
        user = UserService.get_user_by_id(user_id)
        if not user:
            session.clear()
            return jsonify({'success': False, 'message': 'User profile not found.'}), 404

        if user.get('status') != 'active':
            session.clear()
            return jsonify({
                'success': False,
                'message': 'Account is deactivated. Please contact Super Administrator.',
                'error': 'ACCOUNT_DEACTIVATED'
            }), 403

        user_perms = user.get('permissions')
        user_role = user.get('role')

        has_admin_access = (user_perms in ['SUPERADMIN_ACCESS', 'ADMIN_ACCESS']) or \
                           (user_role in ['Admin', 'Super Admin'] and user_perms not in ['STAFF_ACCESS', 'STUDENT_ACCESS'])

        if not has_admin_access:
            session.clear()
            return jsonify({
                'success': False,
                'message': 'Access Denied: Insufficient administrator privileges.',
                'error': 'FORBIDDEN'
            }), 403

        session['user_role'] = user.get('role')
        session['user_permissions'] = user.get('permissions')

        try:
            from services.firebase_service import FirebaseService
            user_sync_data = {
                'user_id': user['user_id'],
                'firebase_uid': user.get('firebase_uid'),
                'name': user.get('name'),
                'email': user.get('email'),
                'role': user.get('role'),
                'permissions': user.get('permissions'),
                'status': user.get('status'),
                'department': user.get('department')
            }
            FirebaseService.sync_status_update('users', user['user_id'], user_sync_data)
        except Exception as e:
            print(f"[Auth Warning] Firestore user sync failed: {e}")

        return jsonify({'success': True, 'user': user}), 200

    @staticmethod
    def get_firebase_config():

        config = {
            'apiKey': Config.FIREBASE_API_KEY,
            'authDomain': Config.FIREBASE_AUTH_DOMAIN,
            'projectId': Config.FIREBASE_PROJECT_ID,
            'storageBucket': Config.FIREBASE_STORAGE_BUCKET,
            'messagingSenderId': Config.FIREBASE_MESSAGING_SENDER_ID,
            'appId': Config.FIREBASE_APP_ID,
            'measurementId': Config.FIREBASE_MEASUREMENT_ID,
        }
        return jsonify({'success': True, 'firebaseConfig': config}), 200

    _forgot_password_cooldown = {}

    @staticmethod
    def forgot_password():
        import time
        data = request.get_json() or {}
        email = data.get('email', '').strip().lower()
        if not email:
            return jsonify({'success': False, 'message': 'Email address is required.'}), 400

        now_ts = time.time()
        last_sent = AuthController._forgot_password_cooldown.get(email, 0)
        if now_ts - last_sent < 60:
            remaining = int(60 - (now_ts - last_sent))
            return jsonify({
                'success': False,
                'message': f'Please wait {remaining} second(s) before requesting another password reset email.'
            }), 429

        from models.user import User
        from database.connection import db
        from services.email_service import EmailService
        from services.firebase_service import FirebaseService
        from firebase_admin import auth

        user = User.query.filter(db.func.lower(User.email) == email).first()
        if not user:
            return jsonify({'success': False, 'message': 'No registered account found with this email address.'}), 404

        try:
            FirebaseService.initialize_admin_sdk()

            reset_link = auth.generate_password_reset_link(user.email)

            success, msg = EmailService.send_password_reset_email(
                user_email=user.email,
                reset_link=reset_link,
                user_name=user.name
            )
            if success:
                AuthController._forgot_password_cooldown[email] = time.time()
                return jsonify({
                    'success': True,
                    'message': f'Password reset link has been successfully sent to {user.email}. Please check your inbox.'
                }), 200
            else:
                return jsonify({'success': False, 'message': msg}), 500
        except Exception as e:
            return jsonify({'success': False, 'message': f'Failed to generate password reset link: {e}'}), 500

    @staticmethod
    def send_profile_password_otp():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Authentication required.'}), 401

        from services.user_service import UserService
        from services.otp_service import OTPService
        from services.email_service import EmailService

        user = UserService.get_user_by_id(user_id)
        if not user or not user.get('email'):
            return jsonify({'success': False, 'message': 'User profile or registered email not found.'}), 404

        user_email = user['email']
        user_name = user.get('name', 'Administrator')

        success, msg, otp_code = OTPService.generate_otp(user_email)
        if not success:
            return jsonify({'success': False, 'message': msg}), 429

        email_sent, email_msg = EmailService.send_password_change_otp_email(
            user_email=user_email,
            otp_code=otp_code,
            user_name=user_name
        )

        if email_sent:
            return jsonify({
                'success': True,
                'message': f'A 6-digit verification code has been sent to {user_email}. Please check your inbox.'
            }), 200
        else:
            return jsonify({'success': False, 'message': email_msg}), 500

    @staticmethod
    def verify_profile_password_otp():
        import time
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Authentication required.'}), 401

        data = request.get_json() or {}
        otp_code = str(data.get('otp_code', '')).strip()

        if not otp_code or len(otp_code) != 6:
            return jsonify({'success': False, 'message': 'Please enter a valid 6-digit verification code.'}), 400

        from services.user_service import UserService
        from services.otp_service import OTPService

        user = UserService.get_user_by_id(user_id)
        if not user or not user.get('email'):
            return jsonify({'success': False, 'message': 'User profile not found.'}), 404

        user_email = user['email']

        otp_valid, otp_msg = OTPService.verify_otp(user_email, otp_code)
        if not otp_valid:
            return jsonify({'success': False, 'message': otp_msg}), 400

        session['profile_otp_verified'] = {
            'email': user_email.lower(),
            'time': time.time()
        }

        return jsonify({
            'success': True,
            'message': 'Identity verified successfully! You may now set your new password.'
        }), 200

    @staticmethod
    def change_profile_password():
        import time
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Authentication required.'}), 401

        data = request.get_json() or {}
        new_password = data.get('new_password', '').strip()
        confirm_password = data.get('confirm_password', '').strip()
        otp_code = str(data.get('otp_code', '')).strip()

        if not new_password or not confirm_password:
            return jsonify({'success': False, 'message': 'New password and confirm password are required.'}), 400

        import re
        if len(new_password) < 8:
            return jsonify({'success': False, 'message': 'Password must be at least 8 characters long.'}), 400
        if not re.search(r'[A-Z]', new_password):
            return jsonify({'success': False, 'message': 'Password must contain at least one uppercase letter.'}), 400
        if not re.search(r'[a-z]', new_password):
            return jsonify({'success': False, 'message': 'Password must contain at least one lowercase letter.'}), 400
        if not re.search(r'[0-9]', new_password):
            return jsonify({'success': False, 'message': 'Password must contain at least one digit (0–9).'}), 400
        if not re.search(r'[!@#$%^&*()\-_=+\[\]{};:\'",.<>?\/\\|`~]', new_password):
            return jsonify({'success': False, 'message': 'Password must contain at least one special character (e.g. !@#$%).'}), 400

        if new_password != confirm_password:
            return jsonify({'success': False, 'message': 'Passwords do not match.'}), 400

        from services.user_service import UserService
        from services.otp_service import OTPService
        from services.firebase_service import FirebaseService
        from services.activity_log_service import ActivityLogService

        user = UserService.get_user_by_id(user_id)
        if not user or not user.get('email'):
            return jsonify({'success': False, 'message': 'User profile not found.'}), 404

        user_email = user['email']
        user_name = user.get('name', session.get('user_name', 'Administrator'))
        user_role = user.get('role', session.get('user_role', 'Admin'))

        verified_session = session.get('profile_otp_verified')
        is_verified = False

        if verified_session and verified_session.get('email', '').lower() == user_email.lower():
            if time.time() - verified_session.get('time', 0) <= 600:
                is_verified = True

        if not is_verified and otp_code:
            otp_valid, otp_msg = OTPService.verify_otp(user_email, otp_code)
            if not otp_valid:
                return jsonify({'success': False, 'message': otp_msg}), 400
            is_verified = True

        if not is_verified:
            return jsonify({'success': False, 'message': 'Verification code required. Please verify your email first.'}), 403

        firebase_id = user.get('firebase_uid') or user_email
        updated, fb_err = FirebaseService.update_firebase_password(firebase_id, new_password)
        if not updated:
            return jsonify({'success': False, 'message': f'Failed to update password: {fb_err}'}), 500

        session.pop('profile_otp_verified', None)

        try:
            ActivityLogService.log_action(
                admin_name=user_name,
                action_type='UPDATE',
                description=f"Administrator '{user_name}' changed their password with email OTP verification.",
                admin_role=user_role,
                user_id=user_id
            )
        except Exception as log_err:
            print(f"[ActivityLog Warning] Could not record password change log: {log_err}")

        return jsonify({
            'success': True,
            'message': 'Password has been updated successfully.'
        }), 200
