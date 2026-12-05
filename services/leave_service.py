from datetime import datetime
from utils.timezone import utc_now, myt_now
from models.leave_application import LeaveApplication
from database.connection import db
from services.activity_log_service import ActivityLogService
from services.firebase_service import FirebaseService


class LeaveService:
    """
    Service for Student Leave Application Review & Management.
    Synchronizes across MySQL and Cloud Firestore (collection: leave_applications).
    """

    @staticmethod
    def sync_from_firestore_if_needed():
        """
        Synchronizes any leave applications from Firestore into MySQL if they don't exist yet.
        """
        try:
            fs_db = FirebaseService.get_firestore_client()
            if not fs_db:
                return
            docs = list(fs_db.collection('leave_applications').stream())
            updated = False
            for d in docs:
                data = d.to_dict()
                app_id = data.get('application_id') or d.id
                existing = LeaveApplication.query.get(app_id)
                if not existing:
                    start_d = None
                    end_d = None
                    if data.get('start_date'):
                        try:
                            start_d = datetime.strptime(str(data.get('start_date')).strip(), '%Y-%m-%d').date()
                        except Exception:
                            pass
                    if data.get('end_date'):
                        try:
                            end_d = datetime.strptime(str(data.get('end_date')).strip(), '%Y-%m-%d').date()
                        except Exception:
                            pass

                    created = utc_now()
                    if data.get('created_at'):
                        try:
                            created = datetime.strptime(str(data.get('created_at')).strip(), '%Y-%m-%d %H:%M:%S')
                        except Exception:
                            pass

                    updated_dt = utc_now()
                    if data.get('updated_at'):
                        try:
                            updated_dt = datetime.strptime(str(data.get('updated_at')).strip(), '%Y-%m-%d %H:%M:%S')
                        except Exception:
                            pass

                    leave = LeaveApplication(
                        application_id=app_id,
                        student_id=data.get('student_id', ''),
                        student_name=data.get('student_name', ''),
                        start_date=start_d or myt_now().date(),
                        end_date=end_d or myt_now().date(),
                        reason_category=data.get('reason_category', 'Medical'),
                        reason=data.get('reason', ''),
                        status=data.get('status', 'Pending'),
                        supporting_document=data.get('supporting_document'),
                        document_data=data.get('document_data'),
                        admin_remarks=data.get('admin_remarks', ''),
                        created_at=created,
                        updated_at=updated_dt
                    )
                    db.session.add(leave)
                    updated = True
                else:
                    # Sync status if Firestore was updated externally
                    fs_status = data.get('status')
                    fs_remarks = data.get('admin_remarks')
                    if fs_status and fs_status != existing.status:
                        existing.status = fs_status
                        existing.admin_remarks = fs_remarks or existing.admin_remarks
                        updated = True

            if updated:
                db.session.commit()
        except Exception as e:
            print(f"[LeaveService Warning] sync_from_firestore_if_needed: {e}")

    @staticmethod
    def get_all_applications():
        LeaveService.sync_from_firestore_if_needed()
        apps = LeaveApplication.query.order_by(LeaveApplication.created_at.desc()).all()
        return [a.to_dict() for a in apps]

    @staticmethod
    def get_application_by_id(app_id):
        sid = str(app_id).strip()
        app = LeaveApplication.query.get(sid)
        return app.to_dict() if app else None

    @staticmethod
    def update_application_status(app_id, status, admin_name="Administrator", admin_remarks="", admin_id=None):
        if status not in ['Approved', 'Rejected', 'Pending']:
            return None, "Invalid status. Must be 'Approved' or 'Rejected'."

        # Revalidate latest state from DB
        try:
            db.session.expire_all()
        except Exception:
            pass

        sid = str(app_id).strip()
        app = LeaveApplication.query.get(sid)
        if not app:
            # Try syncing once
            LeaveService.sync_from_firestore_if_needed()
            app = LeaveApplication.query.get(sid)

        if not app:
            return None, "Leave application not found."

        try:
            db.session.refresh(app)
        except Exception:
            pass

        # Also check latest status in Cloud Firestore in case the student cancelled/withdrew via mobile app
        try:
            fs_db = FirebaseService.get_firestore_client()
            if fs_db:
                fs_doc = fs_db.collection('leave_applications').document(sid).get()
                if fs_doc.exists:
                    fs_data = fs_doc.to_dict() or {}
                    fs_status = str(fs_data.get('status') or '').strip()
                    if fs_status and fs_status.lower() != str(app.status or '').strip().lower():
                        app.status = fs_status
                        app.updated_at = utc_now()
                        db.session.commit()
                else:
                    # Document was deleted from Firestore (student cancelled/withdrew it)
                    if str(app.status or '').strip().lower() == 'pending':
                        app.status = 'Cancelled'
                        app.updated_at = utc_now()
                        db.session.commit()
        except Exception as e:
            print(f"[LeaveService Warning] Firestore live status check skipped: {e}")

        current_status_lower = str(app.status or '').strip().lower()
        if current_status_lower != 'pending':
            if current_status_lower in ('cancelled', 'canceled', 'withdrawn', 'deleted'):
                return None, f"Leave application #{app.application_id} has been {app.status} by the student and can no longer be approved or rejected."
            reviewer = f" by {app.reviewed_by}" if hasattr(app, 'reviewed_by') and app.reviewed_by else ""
            return None, f"Leave application #{app.application_id} has already been {app.status}{reviewer} and cannot be modified."

        # Update MySQL
        app.status = status
        app.admin_remarks = admin_remarks or ''
        app.updated_at = utc_now()
        db.session.commit()

        app_dict = app.to_dict()

        # Log Activity
        ActivityLogService.log_action(
            admin_name,
            'LEAVE_REVIEW',
            f"Reviewed leave application #{app.application_id} for {app.student_name} ({app.student_id}) -> Status: {status}. Remarks: {admin_remarks or 'None'}",
            user_id=admin_id
        )

        # Synchronize to Cloud Firestore (collection: leave_applications)
        now_str = myt_now().strftime('%Y-%m-%d %H:%M:%S')
        FirebaseService.sync_status_update('leave_applications', app.application_id, {
            'application_id': app.application_id,
            'id': app.application_id,
            'status': status,
            'admin_remarks': admin_remarks or '',
            'reviewed_by': admin_name,
            'admin_id': admin_id,
            'updated_at': now_str
        })

        # Send push notification to student in forum_notifications
        try:
            fs_db = FirebaseService.get_firestore_client()
            if fs_db and app.student_id:
                notif_doc_id = f"N{int(datetime.now().timestamp() * 1000)}"
                fs_db.collection('forum_notifications').document(notif_doc_id).set({
                    'target_user_id': str(app.student_id),
                    'sender_user_id': str(admin_id or 'ADMIN'),
                    'sender_name': str(admin_name or 'System Administrator'),
                    'post_id': app.application_id,
                    'post_title': f"Leave Application: {app.reason_category}",
                    'type': 'leave_status',
                    'content': f"Your leave application #{app.application_id} has been {status}. Remarks: {admin_remarks or 'None'}",
                    'is_read': False,
                    'created_at': now_str
                })
        except Exception as e:
            print(f"[LeaveService] Student notification push warning: {e}")

        return app_dict, None
