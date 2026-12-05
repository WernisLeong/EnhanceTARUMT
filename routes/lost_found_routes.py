from flask import Blueprint
from controllers.lost_found_controller import LostFoundController
from utils.decorators import login_required, user_login_required

lost_found_bp = Blueprint('lost_found_bp', __name__, url_prefix='/api/lost-found')

lost_found_bp.route('/items', methods=['GET'])(user_login_required(LostFoundController.list_items))
lost_found_bp.route('/items', methods=['POST'])(user_login_required(LostFoundController.create_item))
lost_found_bp.route('/items/<string:item_id>', methods=['GET'])(user_login_required(LostFoundController.get_item))
lost_found_bp.route('/items/<string:item_id>/scan-ai', methods=['POST'])(user_login_required(LostFoundController.scan_item_ai))
lost_found_bp.route('/ai-search', methods=['POST'])(LostFoundController.search_ai_by_image)

lost_found_bp.route('/notify-match', methods=['POST'])(login_required(LostFoundController.notify_match))
