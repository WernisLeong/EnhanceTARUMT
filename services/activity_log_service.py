from utils.timezone import utc_now, to_myt_str
from models.activity_log import AdminActivityLog
from database.connection import db

class ActivityLogService:

    @staticmethod
    def generate_log_id():
        all_logs = AdminActivityLog.query.all()
        nums = []
        for l in all_logs:
            sid = str(l.log_id or '').strip()
            if sid.startswith('L'):
                try:
                    nums.append(int(sid[1:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1
        return f"L{next_num:010d}"

    @staticmethod
    def log_action(admin_name, action_type, description, admin_role=None, user_id=None):
        # Always prioritize active Flask session identity if user_id was not explicitly passed
        if not user_id:
            try:
                from flask import has_request_context, session
                if has_request_context() and session.get('user_id'):
                    user_id = session.get('user_id')
                    if not admin_name or admin_name in ('System Super Administrator', 'System Administrator', 'Faculty Administrator', 'Super Administrator'):
                        admin_name = session.get('user_name') or session.get('name') or admin_name
                    if not admin_role:
                        admin_role = session.get('user_role') or session.get('role') or admin_role
            except Exception:
                pass

        if user_id:
            try:
                from models.user import User
                live_user = User.query.get(str(user_id))
                if live_user:
                    admin_name = live_user.name or admin_name
                    admin_role = live_user.role or admin_role
            except Exception:
                pass

        if not admin_role:
            if 'super' in str(admin_name).lower():
                admin_role = 'Super Admin'
            else:
                admin_role = 'Admin'

        if not user_id and admin_name:
            try:
                from models.user import User
                matched_user = User.query.filter(User.name == admin_name).first()
                if matched_user:
                    user_id = matched_user.user_id
            except Exception:
                pass

        log_id = ActivityLogService.generate_log_id()

        try:
            entry = AdminActivityLog(
                log_id=log_id,
                user_id=user_id,
                admin_name=admin_name or 'System Administrator',
                admin_role=admin_role,
                action_type=action_type,
                description=description,
                created_at=utc_now()
            )
            db.session.add(entry)
            db.session.commit()

            from services.firebase_service import FirebaseService
            FirebaseService.sync_status_update('admin_activity_logs', entry.log_id, entry.to_dict())

            return entry.to_dict()
        except Exception as e:
            db.session.rollback()
            return {
                'log_id': log_id,
                'id': log_id,
                'user_id': user_id,
                'admin_name': admin_name,
                'admin_role': admin_role,
                'action_type': action_type,
                'description': description,
                'created_at': to_myt_str(utc_now())
            }

    @staticmethod
    def get_all_logs():
        try:
            logs = AdminActivityLog.query.order_by(AdminActivityLog.created_at.desc()).all()
            return [l.to_dict() for l in logs]
        except Exception:
            return []
