from flask import request, jsonify, session
from services.forum_service import ForumService

class ForumController:

    @staticmethod
    def create_post():
        data = request.get_json() or {}

        user_id = session.get('user_id')
        user_role = session.get('user_role')
        user_name = session.get('user_name')

        if not user_id or not user_role:
            return jsonify({'success': False, 'message': 'Session data missing. Please log in again.'}), 401

        current_user = {
            'id': user_id,
            'role': user_role,
            'name': user_name
        }

        post_dict, error = ForumService.create_post(data, current_user)
        if error:
            return jsonify({'success': False, 'message': error}), 400

        return jsonify({
            'success': True,
            'message': 'Announcement created successfully.',
            'post': post_dict
        }), 201

    @staticmethod
    def get_posts():
        limit = request.args.get('limit', type=int)
        posts = ForumService.get_all_posts(limit=limit)
        return jsonify({'success': True, 'posts': posts}), 200

    @staticmethod
    def get_post(post_id):
        post = ForumService.get_post_details(post_id)
        if not post:
            return jsonify({'success': False, 'message': 'Post not found.'}), 404
        return jsonify({'success': True, 'post': post}), 200

    @staticmethod
    def moderate_post(post_id):
        data = request.get_json(silent=True) or {}
        target_status = data.get('status')
        admin_name = session.get('user_name', 'Administrator')
        admin_id = session.get('user_id')
        post_dict, error = ForumService.soft_delete_post(post_id, target_status, admin_name=admin_name, admin_id=admin_id)
        if error:
            return jsonify({'success': False, 'message': error}), 400
        return jsonify({
            'success': True,
            'message': f"Forum post status set to {post_dict['status']}.",
            'post': post_dict
        }), 200

    @staticmethod
    def create_comment(post_id):
        data = request.get_json() or {}
        user_id = session.get('user_id')
        user_role = session.get('user_role')
        user_name = session.get('user_name')

        if not user_id or not user_role:
            return jsonify({'success': False, 'message': 'Session data missing. Please log in again.'}), 401

        current_user = {
            'id': user_id,
            'role': user_role,
            'name': user_name
        }

        comment_dict, error = ForumService.create_comment(post_id, data, current_user)
        if error:
            return jsonify({'success': False, 'message': error}), 400

        return jsonify({
            'success': True,
            'message': 'Comment added successfully.',
            'comment': comment_dict
        }), 201

    @staticmethod
    def moderate_comment(comment_id):
        data = request.get_json(silent=True) or {}
        target_status = data.get('status')
        admin_name = session.get('user_name', 'Administrator')
        admin_id = session.get('user_id')
        comment_dict, error = ForumService.soft_delete_comment(comment_id, target_status, admin_name=admin_name, admin_id=admin_id)
        if error:
            return jsonify({'success': False, 'message': error}), 400
        return jsonify({
            'success': True,
            'message': f"Forum comment status set to {comment_dict['status']}.",
            'comment': comment_dict
        }), 200
