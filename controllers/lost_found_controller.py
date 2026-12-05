from flask import request, jsonify, g, session
from services.lost_found_service import LostFoundService
from services.email_service import EmailService
from services.activity_log_service import ActivityLogService
from models.lost_found import LostFoundItem
from database.connection import db

class LostFoundController:

    @staticmethod
    def create_item():
        data = request.get_json() or {}
        current_user = getattr(g, 'current_user', None) or session.get('user')
        new_item, error = LostFoundService.create_item(data, current_user=current_user)
        if error:
            return jsonify({'success': False, 'message': error}), 400
        return jsonify({
            'success': True,
            'message': f"Lost & Found {new_item['item_type']} record created successfully.",
            'item': new_item,
            'ai_matches': new_item.get('ai_matches', [])
        }), 201

    @staticmethod
    def list_items():
        item_type = request.args.get('item_type')
        status = request.args.get('status')
        limit = request.args.get('limit', type=int)
        items = LostFoundService.get_all_items(item_type=item_type, status=status, limit=limit)
        return jsonify({'success': True, 'items': items}), 200

    @staticmethod
    def get_item(item_id):
        item = LostFoundService.get_item_by_id(item_id)
        if not item:
            return jsonify({'success': False, 'message': 'Item record not found.'}), 404
        return jsonify({'success': True, 'item': item}), 200

    @staticmethod
    def scan_item_ai(item_id):
        matches, error = LostFoundService.scan_ai_matches(item_id)
        if error:
            return jsonify({'success': False, 'message': error}), 400
        return jsonify({'success': True, 'matches': matches, 'count': len(matches)}), 200

    @staticmethod
    def search_ai_by_image():
        """
        Direct AI image search endpoint for Mobile App.
        Body JSON:
        {
            "image": "<base64_string_or_image_url>",
            "target_type": "Found", // (optional, 'Found' or 'Lost', default 'Found')
            "threshold": 0.50 // (optional, default 0.50)
        }
        """
        data = request.get_json() or {}
        image = data.get('image') or data.get('image_url') or data.get('image_base64')
        if not image:
            return jsonify({
                'success': False,
                'message': 'Image source is required (pass base64 data or image URL in "image" field).'
            }), 400

        target_type = data.get('target_type', 'Found')
        threshold = float(data.get('threshold', 0.50))

        try:
            from services.ai_matching_service import AiMatchingService
            matches = AiMatchingService.search_matches_by_image(
                image_source=image,
                target_type=target_type,
                similarity_threshold=threshold
            )
            return jsonify({
                'success': True,
                'target_type': target_type,
                'count': len(matches),
                'matches': matches
            }), 200
        except Exception as e:
            return jsonify({
                'success': False,
                'message': f'AI visual search failed: {str(e)}'
            }), 500

    @staticmethod
    def notify_match():

        data = request.get_json() or {}
        id1 = (data.get('their_item_id') or data.get('item_id_1') or '').strip()
        id2 = (data.get('matched_item_id') or data.get('item_id_2') or '').strip()
        similarity_pct = data.get('similarity_pct', 0)

        if not id1 or not id2:
            return jsonify({'success': False, 'message': 'Both item IDs in the match pair are required.'}), 400

        item1 = db.session.get(LostFoundItem, id1)
        item2 = db.session.get(LostFoundItem, id2)

        if not item1:
            return jsonify({'success': False, 'message': f'Item {id1} not found.'}), 404
        if not item2:
            return jsonify({'success': False, 'message': f'Item {id2} not found.'}), 404

        if item1.item_type == 'Lost' and item2.item_type != 'Lost':
            lost_item, found_item = item1, item2
        elif item2.item_type == 'Lost' and item1.item_type != 'Lost':
            lost_item, found_item = item2, item1
        elif item1.item_type == 'Lost':
            lost_item, found_item = item1, item2
        elif item2.item_type == 'Lost':
            lost_item, found_item = item2, item1
        else:

            lost_item, found_item = item1, item2

        reporter_user = lost_item.user
        reporter_email = reporter_user.email if reporter_user else None
        reporter_name = reporter_user.name if reporter_user else 'Campus Member'

        if not reporter_email:
            return jsonify({
                'success': False,
                'message': f'Reporter email not found for Lost item {lost_item.item_id}. Cannot send notification.'
            }), 400

        current_user = getattr(g, 'current_user', None) or session.get('user') or {}
        admin_name = current_user.get('name', 'Administrator') if isinstance(current_user, dict) else getattr(current_user, 'name', 'Administrator')

        success, msg = EmailService.send_match_notification_email(
            recipient_email=reporter_email,
            recipient_name=reporter_name,
            lost_item=lost_item,
            found_item=found_item,
            similarity_pct=similarity_pct,
            admin_name=admin_name
        )

        try:
            ActivityLogService.log_action(
                admin_name=admin_name,
                action_type='LOST_FOUND_ACTION',
                description=f"Sent AI match notification to Lost item reporter ({reporter_email}) for Lost item {lost_item.item_id} — potential match Found item {found_item.item_id} ({similarity_pct}% similarity)",
                admin_role=current_user.get('role', 'Admin') if isinstance(current_user, dict) else getattr(current_user, 'role', 'Admin'),
                user_id=current_user.get('user_id') if isinstance(current_user, dict) else getattr(current_user, 'user_id', None)
            )
        except Exception as log_err:
            print(f"[ActivityLog Warning] Could not record match notification log: {log_err}")

        return jsonify({
            'success': success,
            'message': msg,
            'recipient_email': reporter_email,
            'lost_item_id': lost_item.item_id,
            'found_item_id': found_item.item_id
        }), 200 if success else 500
