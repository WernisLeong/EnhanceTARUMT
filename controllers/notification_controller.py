from flask import request, jsonify, session
from services.notification_service import NotificationService


class NotificationController:
    """
    Controller for Admin Notification endpoints.
    Session authentication is validated via Flask session.
    Zero MySQL: All persistence is delegated to NotificationService (Cloud Firestore).
    """

    @staticmethod
    def get_data():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Unauthorized'}), 401

        data = NotificationService.get_admin_data(user_id)
        return jsonify({
            'success': True,
            'alert_muted': data.get('alert_muted', False),
            'notifications': data.get('notifications', [])
        }), 200

    @staticmethod
    def add_notification():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Unauthorized'}), 401

        req_json = request.get_json(silent=True) or {}
        notif = req_json.get('notification')
        if not notif or not isinstance(notif, dict):
            return jsonify({'success': False, 'message': 'Invalid notification payload'}), 400

        firebase_uid = session.get('firebase_uid')
        email = session.get('user_email')
        success = NotificationService.save_notification(user_id, notif, firebase_uid=firebase_uid, email=email)
        return jsonify({'success': success}), (200 if success else 500)

    @staticmethod
    def sync_batch():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Unauthorized'}), 401

        req_json = request.get_json(silent=True) or {}
        notifs = req_json.get('notifications')
        if not isinstance(notifs, list):
            return jsonify({'success': False, 'message': 'Invalid notifications list'}), 400

        firebase_uid = session.get('firebase_uid')
        email = session.get('user_email')
        success = NotificationService.save_notifications_batch(user_id, notifs, firebase_uid=firebase_uid, email=email)
        return jsonify({'success': success}), 200
        return jsonify({'success': success}), 200

    @staticmethod
    def update_mute():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Unauthorized'}), 401

        req_json = request.get_json(silent=True) or {}
        alert_muted = bool(req_json.get('alert_muted', False))

        success = NotificationService.update_mute_preference(user_id, alert_muted)
        return jsonify({'success': success, 'alert_muted': alert_muted}), (200 if success else 500)

    @staticmethod
    def mark_read():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Unauthorized'}), 401

        req_json = request.get_json(silent=True) or {}
        notif_id = req_json.get('notif_id')

        if notif_id:
            success = NotificationService.mark_single_read(user_id, notif_id)
        else:
            success = NotificationService.mark_all_read(user_id)

        return jsonify({'success': success}), (200 if success else 500)

    @staticmethod
    def clear_all():
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({'success': False, 'message': 'Unauthorized'}), 401

        success = NotificationService.clear_notifications(user_id)
        return jsonify({'success': success}), (200 if success else 500)

