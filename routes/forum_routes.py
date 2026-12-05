from flask import Blueprint
from controllers.forum_controller import ForumController
from utils.decorators import login_required

forum_bp = Blueprint('forum_bp', __name__, url_prefix='/api/forum')

forum_bp.route('/posts', methods=['GET'])(login_required(ForumController.get_posts))
forum_bp.route('/posts/<string:post_id>', methods=['GET'])(login_required(ForumController.get_post))

forum_bp.route('/posts', methods=['POST'])(login_required(ForumController.create_post))

forum_bp.route('/posts/<string:post_id>/comments', methods=['POST'])(login_required(ForumController.create_comment))

forum_bp.route('/posts/<string:post_id>/moderate', methods=['PATCH'])(login_required(ForumController.moderate_post))
forum_bp.route('/comments/<string:comment_id>/moderate', methods=['PATCH'])(login_required(ForumController.moderate_comment))
