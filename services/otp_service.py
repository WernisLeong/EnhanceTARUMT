import random
import threading
from datetime import datetime, timedelta

class OTPService:

    _store = {}
    _lock = threading.Lock()

    EXPIRY_MINUTES = 10
    COOLDOWN_SECONDS = 60
    MAX_ATTEMPTS = 5

    @classmethod
    def generate_otp(cls, email):

        if not email:
            return False, "Email address is required.", None

        email_key = email.strip().lower()
        now = datetime.now()

        with cls._lock:

            cls._cleanup_expired(now)

            record = cls._store.get(email_key)
            if record:

                elapsed = (now - record['last_sent']).total_seconds()
                if elapsed < cls.COOLDOWN_SECONDS:
                    remaining = int(cls.COOLDOWN_SECONDS - elapsed)
                    return False, f"Please wait {remaining} second(s) before requesting a new code.", None

            otp_code = f"{random.randint(100000, 999999):06d}"
            expires_at = now + timedelta(minutes=cls.EXPIRY_MINUTES)

            cls._store[email_key] = {
                'code': otp_code,
                'expires_at': expires_at,
                'last_sent': now,
                'attempts': 0
            }

            return True, "Verification code generated successfully.", otp_code

    @classmethod
    def verify_otp(cls, email, code):

        if not email or not code:
            return False, "Email and 6-digit verification code are required."

        email_key = email.strip().lower()
        submitted_code = str(code).strip()
        now = datetime.now()

        with cls._lock:
            record = cls._store.get(email_key)
            if not record:
                return False, "No active verification code found or code has expired. Please request a new code."

            if now > record['expires_at']:
                cls._store.pop(email_key, None)
                return False, "Verification code has expired. Please request a new code."

            if record['attempts'] >= cls.MAX_ATTEMPTS:
                cls._store.pop(email_key, None)
                return False, "Too many failed attempts. This verification code is no longer valid. Please request a new one."

            record['attempts'] += 1

            if record['code'] == submitted_code:

                cls._store.pop(email_key, None)
                return True, "Verification successful."
            else:
                remaining = cls.MAX_ATTEMPTS - record['attempts']
                if remaining <= 0:
                    cls._store.pop(email_key, None)
                    return False, "Incorrect verification code. Maximum attempts reached. Please request a new code."
                return False, f"Incorrect verification code. {remaining} attempt(s) remaining."

    @classmethod
    def _cleanup_expired(cls, current_time):

        expired_keys = [
            k for k, v in cls._store.items()
            if current_time > v.get('expires_at', current_time)
        ]
        for k in expired_keys:
            cls._store.pop(k, None)
