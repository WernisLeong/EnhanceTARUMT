from flask import Blueprint
from controllers.auth_controller import AuthController
from utils.decorators import login_required

auth_bp = Blueprint('auth_bp', __name__, url_prefix='/api/auth')

auth_bp.route('/login', methods=['POST'])(AuthController.login)
auth_bp.route('/logout', methods=['POST'])(AuthController.logout)
auth_bp.route('/me', methods=['GET'])(AuthController.get_current_user)
auth_bp.route('/firebase-config', methods=['GET'])(AuthController.get_firebase_config)
auth_bp.route('/forgot-password', methods=['POST'])(AuthController.forgot_password)
auth_bp.route('/profile/send-otp', methods=['POST'])(login_required(AuthController.send_profile_password_otp))
auth_bp.route('/profile/verify-otp', methods=['POST'])(login_required(AuthController.verify_profile_password_otp))
auth_bp.route('/profile/change-password', methods=['POST'])(login_required(AuthController.change_profile_password))
