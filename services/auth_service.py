from models.user import User
from database.connection import db
from services.firebase_service import FirebaseService
from utils.timezone import utc_now

class AuthService:

    @staticmethod
    def authenticate_with_firebase_token(id_token):

        if not id_token:
            return None, "Firebase ID Token is required."

        decoded_token, token_err = FirebaseService.verify_id_token(id_token)
        if token_err or not decoded_token:
            return None, token_err or "Firebase Authentication token verification failed."

        firebase_uid = decoded_token.get('uid')
        email = decoded_token.get('email', '').strip().lower()

        query = User.query
        if firebase_uid and email:
            user = query.filter(
                (User.firebase_uid == firebase_uid) | (db.func.lower(User.email) == email)
            ).first()
        elif firebase_uid:
            user = query.filter(User.firebase_uid == firebase_uid).first()
        elif email:
            user = query.filter(db.func.lower(User.email) == email).first()
        else:
            return None, "Invalid token identity payload."

        if not user:
            return None, "User account not found in system database. Please contact Super Administrator."

        if firebase_uid and user.firebase_uid != firebase_uid:
            user.firebase_uid = firebase_uid
            user.updated_at = utc_now()
            db.session.commit()

        if user.status != 'active':
            return None, "Account is deactivated. Please contact Super Administrator."

        # Strictly check permission: Super Admin or Admin access required
        has_admin_access = (user.permissions in ['SUPERADMIN_ACCESS', 'ADMIN_ACCESS']) or \
                           (user.role in ['Admin', 'Super Admin'] and user.permissions not in ['STAFF_ACCESS', 'STUDENT_ACCESS'])

        if not has_admin_access:
            return None, "Access Denied: Staff and Student accounts are restricted from accessing the Administrative Web Dashboard."

        return user.to_dict(), None
