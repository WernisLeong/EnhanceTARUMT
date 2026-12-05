from datetime import datetime
from utils.timezone import utc_now, myt_now
from models.forum import ForumPost, ForumComment, ForumImage
from models.user import User
from database.connection import db
from services.activity_log_service import ActivityLogService
from services.firebase_service import FirebaseService

class ForumService:

    @staticmethod
    def generate_post_id():
        all_posts = ForumPost.query.all()
        nums = []
        for p in all_posts:
            sid = str(p.post_id or '').strip()
            if sid.startswith('F'):
                try:
                    nums.append(int(sid[1:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1
        return f"F{next_num:09d}"

    @staticmethod
    def generate_comment_id():
        all_comments = ForumComment.query.all()
        nums = []
        for c in all_comments:
            sid = str(c.comment_id or '').strip()
            if sid.startswith('C'):
                try:
                    nums.append(int(sid[1:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1
        return f"C{next_num:09d}"

    @staticmethod
    def generate_image_id():
        all_images = ForumImage.query.all()
        nums = []
        for img in all_images:
            sid = str(img.image_id or '').strip()
            if sid.startswith('IMG'):
                try:
                    nums.append(int(sid[3:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1
        return f"IMG{next_num:09d}"

    @staticmethod
    def create_post(post_data, current_user=None):
        title = (post_data.get('title') or '').strip()
        content = (post_data.get('content') or post_data.get('description') or '').strip()

        if not title:
            return None, "Title is required."
        if not content:
            return None, "Content is required."

        raw_images = post_data.get('images') or []
        if isinstance(raw_images, str):
            raw_images = [raw_images]
        single_image = post_data.get('image_url')
        if single_image and single_image not in raw_images:
            raw_images.append(single_image)

        user_role = current_user.get('role', '') if isinstance(current_user, dict) else (getattr(current_user, 'role', '') if current_user else '')
        if user_role in ['Super Admin', 'Admin']:
            category = 'Announcement'
        else:
            category = 'Academic'

        user_id = current_user.get('user_id') or current_user.get('id') if isinstance(current_user, dict) else (getattr(current_user, 'user_id', None) or getattr(current_user, 'id', None) if current_user else None)
        if user_id:
            user_id = str(user_id).strip()
            if not User.query.get(user_id):
                user_id = None
        author_name = current_user.get('name', 'Faculty Administrator') if isinstance(current_user, dict) else (getattr(current_user, 'name', 'Faculty Administrator') if current_user else 'Faculty Administrator')

        post_id = post_data.get('post_id') or post_data.get('id') or ForumService.generate_post_id()
        is_anonymous = bool(post_data.get('is_anonymous', False))

        new_post = ForumPost(
            post_id=post_id,
            title=title,
            content=content,
            user_id=user_id,
            author_name=author_name,
            category=category,
            status='active',
            is_anonymous=is_anonymous,
            comments_count=0
        )

        db.session.add(new_post)
        db.session.flush()

        for img_url in raw_images:
            if img_url and str(img_url).strip():
                img_id = ForumService.generate_image_id()
                forum_img = ForumImage(
                    image_id=img_id,
                    post_id=new_post.post_id,
                    comment_id=None,
                    image_url=str(img_url).strip()
                )
                db.session.add(forum_img)
                db.session.flush()

        db.session.commit()

        post_dict = new_post.to_dict(include_comments=True)

        ActivityLogService.log_action(
            author_name,
            'FORUM_POST_CREATE',
            f"Created forum announcement/post ID #{new_post.post_id} ('{title}') with {len(raw_images)} image(s) under category '{category}'."
        )
        FirebaseService.sync_status_update('forum_posts', new_post.post_id, post_dict)
        return post_dict, None

    @staticmethod
    def create_comment(post_id, comment_data, current_user=None):
        content = (comment_data.get('content') or '').strip()
        raw_images = comment_data.get('images') or []
        if isinstance(raw_images, str):
            raw_images = [raw_images]
        single_image = comment_data.get('image_url')
        if single_image and single_image not in raw_images:
            raw_images.append(single_image)
        valid_images = [u for u in raw_images if u and str(u).strip()]

        if not content and not valid_images:
            return None, "Comment content or at least one photo is required."

        post = ForumService._find_post(post_id)
        if not post:
            return None, "Post not found."

        user_id = current_user.get('user_id') or current_user.get('id') if isinstance(current_user, dict) else (getattr(current_user, 'user_id', None) or getattr(current_user, 'id', None) if current_user else None)
        if user_id:
            user_id = str(user_id).strip()
            if not User.query.get(user_id):
                user_id = None
        author_name = current_user.get('name', 'Campus Member') if isinstance(current_user, dict) else (getattr(current_user, 'name', 'Campus Member') if current_user else 'Campus Member')

        comment_id = comment_data.get('comment_id') or comment_data.get('id') or ForumService.generate_comment_id()
        parent_id = comment_data.get('parent_id') or None
        if parent_id:
            parent_id = str(parent_id).strip()
            parent_comment = ForumService._find_comment(parent_id)
            if not parent_comment or parent_comment.post_id != post.post_id:
                parent_id = None
        is_anonymous = bool(comment_data.get('is_anonymous', False))

        new_comment = ForumComment(
            comment_id=comment_id,
            post_id=post.post_id,
            content=content,
            user_id=user_id,
            author_name=author_name,
            status='active',
            parent_id=parent_id,
            is_anonymous=is_anonymous
        )

        db.session.add(new_comment)
        db.session.flush()

        for img_url in valid_images:
            if img_url and str(img_url).strip():
                img_id = ForumService.generate_image_id()
                forum_img = ForumImage(
                    image_id=img_id,
                    post_id=None,
                    comment_id=new_comment.comment_id,
                    image_url=str(img_url).strip()
                )
                db.session.add(forum_img)
                db.session.flush()

        post.comments_count = len(post.comments)
        db.session.commit()

        comment_dict = new_comment.to_dict()
        ActivityLogService.log_action(
            author_name,
            'FORUM_COMMENT_CREATE',
            f"Added comment ID #{new_comment.comment_id} to post ID #{post.post_id} with {len(raw_images)} image(s)."
        )
        FirebaseService.sync_status_update('forum_comments', new_comment.comment_id, comment_dict)
        return comment_dict, None

    @staticmethod
    def get_all_posts(limit=None):
        from sqlalchemy.orm import joinedload
        db.session.expire_all()
        query = ForumPost.query.options(
            joinedload(ForumPost.user),
            joinedload(ForumPost.images)
        ).order_by(ForumPost.post_id.desc())

        if limit and limit > 0:
            query = query.limit(limit)

        posts = query.all()
        return [p.to_dict(include_comments=False, include_images=False) for p in posts]

    @staticmethod
    def _find_post(post_id):
        sid = str(post_id).strip()
        post = ForumPost.query.get(sid)
        if not post and sid.isdigit():
            padded = f"F{int(sid):09d}"
            post = ForumPost.query.get(padded)
        return post

    @staticmethod
    def _find_comment(comment_id):
        sid = str(comment_id).strip()
        comment = ForumComment.query.get(sid)
        if not comment and sid.isdigit():
            padded = f"C{int(sid):09d}"
            comment = ForumComment.query.get(padded)
        return comment

    @staticmethod
    def get_post_details(post_id):
        from sqlalchemy.orm import joinedload
        db.session.expire_all()
        sid = str(post_id).strip()
        query = ForumPost.query.options(
            joinedload(ForumPost.user),
            joinedload(ForumPost.images),
            joinedload(ForumPost.comments).joinedload(ForumComment.user),
            joinedload(ForumPost.comments).joinedload(ForumComment.images)
        )
        post = query.filter(ForumPost.post_id == sid).first()
        if not post and sid.isdigit():
            padded = f"F{int(sid):09d}"
            post = query.filter(ForumPost.post_id == padded).first()
        if not post:
            return None
        return post.to_dict(include_comments=True, include_images=True)

    @staticmethod
    def soft_delete_post(post_id, target_status=None, admin_name=None, admin_id=None):
        post = ForumService._find_post(post_id)
        if not post:
            return None, "Forum post not found."

        if target_status in ['active', 'hidden']:
            new_status = target_status
        else:
            new_status = 'active' if post.status == 'hidden' else 'hidden'

        post.status = new_status
        post.updated_at = utc_now()
        db.session.commit()

        action_word = "Restored" if new_status == 'active' else "Hid"
        effective_admin = admin_name or 'Faculty Administrator'
        ActivityLogService.log_action(
            effective_admin,
            'FORUM_MODERATION',
            f"{action_word} forum post ID #{post.post_id} ('{post.title}').",
            user_id=admin_id
        )
        now_str = myt_now().strftime('%Y-%m-%d %H:%M:%S')
        FirebaseService.sync_status_update('forum_posts', post.post_id, {
            'post_id': post.post_id,
            'id': post.post_id,
            'status': new_status,
            'title': post.title,
            'user_id': post.user_id,
            'author_name': post.author_name,
            'reviewed_by': effective_admin,
            'admin_name': effective_admin,
            'admin_id': admin_id,
            'updated_at': now_str
        })
        return post.to_dict(include_comments=True), None

    @staticmethod
    def soft_delete_comment(comment_id, target_status=None, admin_name=None, admin_id=None):
        comment = ForumService._find_comment(comment_id)
        if not comment:
            return None, "Comment not found."

        if target_status in ['active', 'hidden']:
            new_status = target_status
        else:
            new_status = 'active' if comment.status == 'hidden' else 'hidden'

        comment.status = new_status

        if new_status == 'hidden':
            def _cascade_hide(parent_cid):
                children = ForumComment.query.filter_by(parent_id=parent_cid).all()
                for child in children:
                    child.status = 'hidden'
                    now_str = myt_now().strftime('%Y-%m-%d %H:%M:%S')
                    FirebaseService.sync_status_update('forum_comments', child.comment_id, {
                        'status': 'hidden',
                        'reviewed_by': admin_name or 'Faculty Administrator',
                        'admin_name': admin_name or 'Faculty Administrator',
                        'admin_id': admin_id,
                        'updated_at': now_str
                    })
                    _cascade_hide(child.comment_id)
            _cascade_hide(comment.comment_id)

        db.session.commit()

        action_word = "Restored" if new_status == 'active' else "Hid"
        effective_admin = admin_name or 'Faculty Administrator'
        ActivityLogService.log_action(
            effective_admin,
            'FORUM_MODERATION',
            f"{action_word} comment ID #{comment.comment_id} under post ID #{comment.post_id}.",
            user_id=admin_id
        )
        now_str = myt_now().strftime('%Y-%m-%d %H:%M:%S')
        FirebaseService.sync_status_update('forum_comments', comment.comment_id, {
            'comment_id': comment.comment_id,
            'id': comment.comment_id,
            'status': new_status,
            'post_id': comment.post_id,
            'user_id': comment.user_id,
            'author_name': comment.author_name,
            'reviewed_by': effective_admin,
            'admin_name': effective_admin,
            'admin_id': admin_id,
            'updated_at': now_str
        })
        return comment.to_dict(), None
