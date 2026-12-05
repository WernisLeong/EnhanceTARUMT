from flask import Blueprint
from controllers.replacement_controller import ReplacementController
from utils.decorators import login_required

replacement_bp = Blueprint('replacement_bp', __name__, url_prefix='/api/replacement-class')

replacement_bp.route('/requests', methods=['GET'])(login_required(ReplacementController.list_requests))
replacement_bp.route('/requests/<string:request_id>', methods=['GET'])(login_required(ReplacementController.get_request))
replacement_bp.route('/requests/<string:request_id>/conflict', methods=['GET'])(login_required(ReplacementController.get_conflict))
replacement_bp.route('/requests/<string:request_id>/document', methods=['GET'])(login_required(ReplacementController.get_document))
replacement_bp.route('/requests/<string:request_id>/review', methods=['PATCH'])(login_required(ReplacementController.review_request))
