from flask import Blueprint
from controllers.leave_controller import LeaveController
from utils.decorators import login_required

leave_bp = Blueprint('leave_bp', __name__, url_prefix='/api/leave')

leave_bp.route('', methods=['GET'])(login_required(LeaveController.list_applications))
leave_bp.route('/<app_id>', methods=['GET'])(login_required(LeaveController.get_application))
leave_bp.route('/<app_id>/review', methods=['POST'])(login_required(LeaveController.review_application))
leave_bp.route('/<app_id>/document', methods=['GET'])(login_required(LeaveController.get_document))
