from flask import Blueprint
from controllers.notification_controller import NotificationController
from utils.decorators import login_required

notification_bp = Blueprint('notification_bp', __name__, url_prefix='/api/notifications')

notification_bp.route('', methods=['GET'])(login_required(NotificationController.get_data))
notification_bp.route('', methods=['POST'])(login_required(NotificationController.add_notification))
notification_bp.route('/sync-batch', methods=['POST'])(login_required(NotificationController.sync_batch))
notification_bp.route('/mute', methods=['POST'])(login_required(NotificationController.update_mute))
notification_bp.route('/mark-read', methods=['POST'])(login_required(NotificationController.mark_read))
notification_bp.route('/clear', methods=['POST'])(login_required(NotificationController.clear_all))

