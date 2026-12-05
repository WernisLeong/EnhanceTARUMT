from flask import Blueprint
from controllers.user_controller import UserController
from utils.decorators import login_required, admin_required

user_bp = Blueprint('user_bp', __name__, url_prefix='/api/users')

user_bp.route('/', methods=['GET'])(admin_required(UserController.list_users))

user_bp.route('/', methods=['POST'])(admin_required(UserController.create_user))

user_bp.route('/template', methods=['GET'])(admin_required(UserController.download_import_template))

user_bp.route('/import', methods=['POST'])(admin_required(UserController.import_users))

user_bp.route('/<string:user_id>', methods=['GET'])(admin_required(UserController.get_user))
user_bp.route('/<string:user_id>', methods=['PUT'])(admin_required(UserController.update_user))

user_bp.route('/<string:user_id>/status', methods=['PATCH'])(admin_required(UserController.set_user_status))
