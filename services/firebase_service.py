import os
import threading
import firebase_admin
from firebase_admin import credentials, firestore, auth

class FirebaseService:

    _db = None

    @classmethod
    def initialize_admin_sdk(cls):

        if firebase_admin._apps:
            return

        cred_path = os.environ.get('FIREBASE_CREDENTIALS_PATH', 'firebase-credentials.json')
        if os.path.exists(cred_path):
            try:
                cred = credentials.Certificate(cred_path)
                firebase_admin.initialize_app(cred)
                print("[Firebase] Admin SDK initialized with service account credentials.")
            except Exception as e:
                print(f"[Firebase Warning] Could not initialize Admin SDK with credentials file: {e}")
        else:
            try:
                project_id = os.environ.get('FIREBASE_PROJECT_ID', 'tarumt-fyp-firebase')
                firebase_admin.initialize_app(options={'projectId': project_id})
                print(f"[Firebase] Admin SDK initialized with Project ID: {project_id}")
            except Exception as e:
                print(f"[Firebase Warning] Admin SDK initialization failed (no credentials file found): {e}")

    @classmethod
    def get_firestore_client(cls):

        if cls._db is not None:
            return cls._db

        cls.initialize_admin_sdk()
        try:
            if firebase_admin._apps:
                cls._db = firestore.client()
                print("[Firebase] Cloud Firestore client initialized.")
                return cls._db
        except Exception as e:
            print(f"[Firebase Warning] Firestore client initialization failed: {e}")

        return None

    @classmethod
    def verify_id_token(cls, id_token):

        if not id_token or not isinstance(id_token, str):
            return None, "Invalid or missing Firebase ID Token."

        cls.initialize_admin_sdk()

        if not firebase_admin._apps:
            return None, "Firebase Admin SDK is not initialized. Cannot verify ID Token."

        try:
            decoded_token = auth.verify_id_token(id_token, check_revoked=False)
            return decoded_token, None
        except auth.RevokedIdTokenError:
            return None, "Firebase ID Token has been revoked. Please sign in again."
        except auth.ExpiredIdTokenError:
            return None, "Firebase ID Token has expired. Please sign in again."
        except auth.InvalidIdTokenError as e:
            return None, f"Firebase ID Token is invalid: {e}"
        except Exception as e:
            return None, f"Firebase token verification failed: {e}"

    @classmethod
    def sync_status_update(cls, collection_name, document_id, update_data):

        def _bg_sync():
            try:
                db_client = cls.get_firestore_client()
                if db_client:
                    doc_ref = db_client.collection(collection_name).document(str(document_id))
                    doc_ref.set(update_data, merge=True)
                    print(f"[Firebase Sync] Firestore '{collection_name}/{document_id}' synchronized.")
                else:
                    print(f"[Firebase Sync Skipped] Firestore not configured. Skipping sync: {collection_name}/{document_id}")
            except Exception as e:
                print(f"[Firebase Error] Firestore sync failed for '{collection_name}/{document_id}': {e}")

        threading.Thread(target=_bg_sync, daemon=True).start()
        return True

    @classmethod
    def create_firebase_user(cls, email, password, display_name=None):

        cls.initialize_admin_sdk()

        if not firebase_admin._apps:
            return None, "Firebase Admin SDK not initialized. Please ensure firebase-credentials.json is placed in the project root."

        try:
            user_record = auth.create_user(
                email=email,
                password=password,
                display_name=display_name or email.split('@')[0],
                email_verified=False
            )
            print(f"[Firebase Auth] Successfully created Firebase user for {email} (UID: {user_record.uid})")
            return user_record.uid, None
        except auth.EmailAlreadyExistsError:
            return None, f"An account with email '{email}' already exists. Please use a different email address."
        except Exception as e:
            err_str = str(e)
            err_upper = err_str.upper()
            print(f"[Firebase Auth Warning] Failed to create Firebase user {email}: {e}")
            if 'INVALID_EMAIL' in err_upper or 'MALFORMED' in err_upper or 'INVALID EMAIL' in err_upper:
                return None, "Invalid email address format. Please enter a valid email (e.g. name@tarc.edu.my or name@student.tarc.edu.my)."
            if 'EMAIL_EXISTS' in err_upper or 'ALREADY EXISTS' in err_upper:
                return None, f"An account with email '{email}' already exists. Please use a different email address."
            if 'WEAK_PASSWORD' in err_upper or 'PASSWORD' in err_upper:
                return None, "Password does not meet security requirements (minimum 6 characters)."
            if 'TOO_MANY_ATTEMPTS' in err_upper or 'QUOTA' in err_upper:
                return None, "Authentication service is temporarily busy. Please try again in a moment."
            return None, "Unable to create authentication account. Please check the email address and try again."

    @classmethod
    def update_firebase_password(cls, uid_or_email, new_password):

        cls.initialize_admin_sdk()

        if not firebase_admin._apps:
            return False, "Firebase Admin SDK is not initialized."

        try:
            if '@' in uid_or_email:
                user_record = auth.get_user_by_email(uid_or_email)
                uid = user_record.uid
            else:
                uid = uid_or_email

            auth.update_user(uid, password=new_password)
            print(f"[Firebase Auth] Password updated in Firebase for {uid_or_email}")
            return True, None
        except Exception as e:
            print(f"[Firebase Auth Warning] Failed to update password for {uid_or_email}: {e}")
            return False, str(e)
