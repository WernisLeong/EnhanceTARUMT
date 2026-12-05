from functools import wraps
from flask import session, jsonify

def _get_live_user(user_id):

    from models.user import User
    from database.connection import db
    try:
        db.session.expire_all()
    except Exception:
        pass
    return User.query.get(str(user_id))

def login_required(f):

    @wraps(f)
    def decorated(*args, **kwargs):
        user_id = session.get('user_id')

        if not user_id:
            return jsonify({
                'success': False,
                'message': 'Authentication required. Please log in to access this resource.',
                'error': 'UNAUTHENTICATED'
            }), 401

        user = _get_live_user(user_id)
        if not user:
            session.clear()
            return jsonify({
                'success': False,
                'message': 'User account not found. Please log in again.',
                'error': 'UNAUTHENTICATED'
            }), 401

        if user.status != 'active':
            session.clear()
            return jsonify({
                'success': False,
                'message': 'Your account has been deactivated. Please contact Super Administrator.',
                'error': 'ACCOUNT_DEACTIVATED'
            }), 403

        # Access check: strictly restricted to Super Admin or Admin permissions
        has_admin_privilege = (user.permissions in ('ADMIN_ACCESS', 'SUPERADMIN_ACCESS')) or \
                              (user.role in ('Admin', 'Super Admin') and user.permissions not in ('STAFF_ACCESS', 'STUDENT_ACCESS'))

        if not has_admin_privilege:
            session.clear()
            return jsonify({
                'success': False,
                'message': 'Access Denied. Insufficient privileges to access this resource.',
                'error': 'FORBIDDEN'
            }), 403

        session['user_role'] = user.role
        session['user_permissions'] = user.permissions

        return f(*args, **kwargs)
    return decorated

def user_login_required(f):

    @wraps(f)
    def decorated(*args, **kwargs):
        user_id = session.get('user_id')

        # Allow Mobile App to authenticate via Firebase ID Token in Authorization header
        if not user_id:
            from flask import request
            auth_header = request.headers.get('Authorization', '')
            if auth_header.startswith('Bearer '):
                id_token = auth_header.split('Bearer ')[1].strip()
                if id_token:
                    try:
                        from services.firebase_service import FirebaseService
                        decoded_token, _ = FirebaseService.verify_id_token(id_token)
                        if decoded_token:
                            fb_uid = decoded_token.get('uid')
                            email = decoded_token.get('email', '').strip().lower()
                            from models.user import User
                            from database.connection import db
                            user_obj = User.query.filter(
                                (User.firebase_uid == fb_uid) | (db.func.lower(User.email) == email)
                            ).first()
                            if user_obj:
                                user_id = user_obj.user_id
                                session['user_id'] = user_obj.user_id
                                session['user_role'] = user_obj.role
                                session['user_permissions'] = user_obj.permissions
                                session['user_name'] = user_obj.name
                    except Exception as e:
                        print(f"[Auth] Mobile Bearer token check error: {e}")

        if not user_id:
            return jsonify({
                'success': False,
                'message': 'Authentication required. Please log in or provide a valid Bearer token.',
                'error': 'UNAUTHENTICATED'
            }), 401

        user = _get_live_user(user_id)
        if not user:
            session.clear()
            return jsonify({
                'success': False,
                'message': 'User account not found. Please log in again.',
                'error': 'UNAUTHENTICATED'
            }), 401

        if user.status != 'active':
            session.clear()
            return jsonify({
                'success': False,
                'message': 'Your account has been deactivated. Please contact Super Administrator.',
                'error': 'ACCOUNT_DEACTIVATED'
            }), 403

        return f(*args, **kwargs)
    return decorated

def admin_required(f):

    @wraps(f)
    def decorated(*args, **kwargs):
        user_id = session.get('user_id')

        if not user_id:
            return jsonify({
                'success': False,
                'message': 'Authentication required. Please log in to access this resource.',
                'error': 'UNAUTHENTICATED'
            }), 401

        user = _get_live_user(user_id)
        if not user:
            session.clear()
            return jsonify({
                'success': False,
                'message': 'User account not found. Please log in again.',
                'error': 'UNAUTHENTICATED'
            }), 401

        if user.status != 'active':
            session.clear()
            return jsonify({
                'success': False,
                'message': 'Your account has been deactivated. Please contact Super Administrator.',
                'error': 'ACCOUNT_DEACTIVATED'
            }), 403

        # Strictly verify Super Admin permission
        is_super_admin = (user.permissions == 'SUPERADMIN_ACCESS') or \
                         (user.role == 'Super Admin' and user.permissions != 'ADMIN_ACCESS')

        if not is_super_admin:
            return jsonify({
                'success': False,
                'message': 'Access Denied. This action requires Super Administrator privileges.',
                'error': 'FORBIDDEN'
            }), 403

        session['user_role'] = user.role
        session['user_permissions'] = user.permissions

        return f(*args, **kwargs)
    return decorated
