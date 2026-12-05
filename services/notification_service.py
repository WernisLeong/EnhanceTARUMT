from datetime import datetime
from services.firebase_service import FirebaseService
from google.cloud import firestore


class NotificationService:
    COLLECTION = 'admin_user_data'
    MAX_NOTIFICATIONS = 200

    @classmethod
    def _get_doc_ref(cls, user_id):
        if not user_id:
            return None
        db = FirebaseService.get_firestore_client()
        if not db:
            return None
        return db.collection(cls.COLLECTION).document(str(user_id))

    @classmethod
    def get_admin_data(cls, user_id):
        """
        Retrieves notification history and mute preference for the given admin user.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref:
            return {'alert_muted': False, 'notifications': []}

        try:
            doc = doc_ref.get()
            if doc.exists:
                data = doc.to_dict() or {}
                return {
                    'alert_muted': bool(data.get('alert_muted', False)),
                    'notifications': data.get('notifications', []) or []
                }
        except Exception as e:
            print(f"[NotificationService Warning] get_admin_data error: {e}")

        return {'alert_muted': False, 'notifications': []}

    @classmethod
    def save_notification(cls, user_id, notif_data, firebase_uid=None, email=None):
        """
        Atomically prepends a new notification into admin's notifications array using a Firestore transaction.
        Deduplicates by ID or (targetId + title).
        Pruning policy: Keeps all unread notifications; only drops oldest read items if total > 200.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref or not notif_data:
            return False

        db = FirebaseService.get_firestore_client()
        transaction = db.transaction()

        @firestore.transactional
        def _txn_save(txn):
            snapshot = doc_ref.get(transaction=txn)
            existing_data = snapshot.to_dict() if snapshot.exists else {}
            notifs = existing_data.get('notifications', []) or []

            target_id = notif_data.get('targetId')
            title = notif_data.get('title')
            notif_id = notif_data.get('id')
            message = notif_data.get('message')
            timestamp = notif_data.get('timestamp') or 0

            for existing in notifs:
                # 1. Exact ID match (already saved)
                if notif_id and existing.get('id') == notif_id:
                    return True
                # 2. Short-window duplicate protection: Discard ONLY identical targetId + title + message within 5 seconds
                if target_id and existing.get('targetId') == target_id and existing.get('title') == title:
                    if existing.get('message') == message:
                        existing_ts = existing.get('timestamp') or 0
                        if abs(timestamp - existing_ts) < 5000:
                            return True

            notifs.insert(0, notif_data)

            # Bounded retention with unread protection
            if len(notifs) > cls.MAX_NOTIFICATIONS:
                unread = [n for n in notifs if not n.get('read')]
                read = [n for n in notifs if n.get('read')]
                available_for_read = max(0, cls.MAX_NOTIFICATIONS - len(unread))
                notifs = unread + read[:available_for_read]
                notifs.sort(key=lambda x: x.get('timestamp', 0), reverse=True)

            update_payload = {
                'user_id': str(user_id),
                'notifications': notifs,
                'updated_at': datetime.utcnow().isoformat()
            }
            if firebase_uid:
                update_payload['firebase_uid'] = str(firebase_uid)
            if email:
                update_payload['email'] = str(email)

            txn.set(doc_ref, update_payload, merge=True)
            return True

        try:
            return _txn_save(transaction)
        except Exception as e:
            print(f"[NotificationService Warning] Transaction save_notification error: {e}")
            return False

    @classmethod
    def save_notifications_batch(cls, user_id, notif_list, firebase_uid=None, email=None):
        """
        Allows importing initial localStorage notifications into Firestore if document has no notifications yet.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref or not notif_list:
            return False

        db = FirebaseService.get_firestore_client()
        transaction = db.transaction()

        @firestore.transactional
        def _txn_batch(txn):
            snapshot = doc_ref.get(transaction=txn)
            existing_data = snapshot.to_dict() if snapshot.exists else {}
            existing_notifs = existing_data.get('notifications', []) or []
            if existing_notifs:
                return True

            trimmed = notif_list[:cls.MAX_NOTIFICATIONS]
            update_payload = {
                'user_id': str(user_id),
                'notifications': trimmed,
                'updated_at': datetime.utcnow().isoformat()
            }
            if firebase_uid:
                update_payload['firebase_uid'] = str(firebase_uid)
            if email:
                update_payload['email'] = str(email)

            txn.set(doc_ref, update_payload, merge=True)
            return True

        try:
            return _txn_batch(transaction)
        except Exception as e:
            print(f"[NotificationService Warning] Transaction save_notifications_batch error: {e}")
            return False

    @classmethod
    def update_mute_preference(cls, user_id, alert_muted):
        """
        Saves Alert/Mute preference in Firestore for this admin account.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref:
            return False

        try:
            doc_ref.set({
                'user_id': str(user_id),
                'alert_muted': bool(alert_muted),
                'updated_at': datetime.utcnow().isoformat()
            }, merge=True)
            return True
        except Exception as e:
            print(f"[NotificationService Warning] update_mute_preference error: {e}")
            return False

    @classmethod
    def mark_all_read(cls, user_id):
        """
        Atomically marks all notifications as read for this admin account in Firestore.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref:
            return False

        db = FirebaseService.get_firestore_client()
        transaction = db.transaction()

        @firestore.transactional
        def _txn_mark_all(txn):
            snapshot = doc_ref.get(transaction=txn)
            if not snapshot.exists:
                return True
            data = snapshot.to_dict() or {}
            notifs = data.get('notifications', []) or []
            for n in notifs:
                n['read'] = True

            txn.set(doc_ref, {
                'notifications': notifs,
                'updated_at': datetime.utcnow().isoformat()
            }, merge=True)
            return True

        try:
            return _txn_mark_all(transaction)
        except Exception as e:
            print(f"[NotificationService Warning] Transaction mark_all_read error: {e}")
            return False

    @classmethod
    def mark_single_read(cls, user_id, notif_id):
        """
        Atomically marks a specific notification as read.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref or not notif_id:
            return False

        db = FirebaseService.get_firestore_client()
        transaction = db.transaction()

        @firestore.transactional
        def _txn_mark_single(txn):
            snapshot = doc_ref.get(transaction=txn)
            if not snapshot.exists:
                return True
            data = snapshot.to_dict() or {}
            notifs = data.get('notifications', []) or []
            found = False
            for n in notifs:
                if n.get('id') == notif_id:
                    n['read'] = True
                    found = True
                    break
            if not found:
                return True

            txn.set(doc_ref, {
                'notifications': notifs,
                'updated_at': datetime.utcnow().isoformat()
            }, merge=True)
            return True

        try:
            return _txn_mark_single(transaction)
        except Exception as e:
            print(f"[NotificationService Warning] Transaction mark_single_read error: {e}")
            return False

    @classmethod
    def clear_notifications(cls, user_id):
        """
        Clears notification history for this admin account in Firestore.
        """
        doc_ref = cls._get_doc_ref(user_id)
        if not doc_ref:
            return False

        try:
            doc_ref.set({
                'user_id': str(user_id),
                'notifications': [],
                'updated_at': datetime.utcnow().isoformat()
            }, merge=True)
            return True
        except Exception as e:
            print(f"[NotificationService Warning] clear_notifications error: {e}")
            return False
