from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class ForumImage(db.Model):
    __tablename__ = 'forum_images'

    image_id = db.Column(db.String(50), primary_key=True)
    post_id = db.Column(
        db.String(50),
        db.ForeignKey('forum_posts.post_id', ondelete='CASCADE'),
        nullable=True
    )
    comment_id = db.Column(
        db.String(50),
        db.ForeignKey('forum_comments.comment_id', ondelete='CASCADE'),
        nullable=True
    )
    image_url = db.Column(db.Text, nullable=False)
    display_order = db.Column(db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=utc_now)

    def __init__(self, image_id=None, post_id=None, comment_id=None, image_url=None, display_order=0, **kwargs):
        super().__init__(
            image_id=image_id,
            post_id=post_id,
            comment_id=comment_id,
            image_url=image_url,
            display_order=display_order,
            **kwargs
        )

    def to_dict(self):
        return {
            'image_id': self.image_id,
            'id': self.image_id,
            'post_id': self.post_id,
            'comment_id': self.comment_id,
            'image_url': self.image_url,
            'display_order': self.display_order,
            'created_at': to_myt_str(self.created_at)
        }

class ForumPost(db.Model):
    __tablename__ = 'forum_posts'

    post_id = db.Column(db.String(50), primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    content = db.Column(db.Text, nullable=False)

    user_id = db.Column(
        db.String(50),
        db.ForeignKey('users.user_id', ondelete='SET NULL'),
        nullable=True
    )

    author_name = db.Column(db.String(100), nullable=False)
    category = db.Column(
        db.String(50),
        nullable=True,
        default='General'
    )

    status = db.Column(
        db.String(20),
        nullable=False,
        default='active'
    )

    is_anonymous = db.Column(
        db.Boolean,
        nullable=False,
        default=False
    )

    comments_count = db.Column(
        db.Integer,
        default=0
    )

    views = db.Column(
        db.Integer,
        default=0,
        nullable=False
    )

    likes = db.Column(
        db.Integer,
        default=0,
        nullable=False
    )

    created_at = db.Column(
        db.DateTime,
        default=utc_now
    )

    updated_at = db.Column(
        db.DateTime,
        default=utc_now,
        onupdate=utc_now
    )

    user = db.relationship('User', foreign_keys=[user_id], lazy=True)
    comments = db.relationship(
        'ForumComment',
        backref='post',
        lazy=True,
        cascade='all, delete-orphan'
    )
    images = db.relationship(
        'ForumImage',
        foreign_keys='ForumImage.post_id',
        backref='post',
        lazy=True,
        order_by='ForumImage.display_order.asc(), ForumImage.created_at.asc()',
        cascade='all, delete-orphan'
    )

    def __init__(self, post_id=None, title=None, content=None, user_id=None, author_name=None, category='General', status='active', is_anonymous=False, comments_count=0, **kwargs):

        kwargs.pop('image_url', None)
        super().__init__(
            post_id=post_id,
            title=title,
            content=content,
            user_id=user_id,
            author_name=author_name,
            category=category,
            status=status,
            is_anonymous=is_anonymous,
            comments_count=comments_count,
            **kwargs
        )

    def to_dict(self, include_comments=False, include_images=True):
        if include_images:
            images_list = sorted(
                [img.to_dict() for img in self.images],
                key=lambda x: (x.get('display_order', 0), x.get('created_at') or '')
            ) if self.images else []
            first_img = images_list[0]['image_url'] if images_list else None
        else:
            images_list = []
            first_img = None

        image_count = len(self.images) if self.images else 0

        data = {
            'post_id': self.post_id,
            'id': self.post_id,
            'title': self.title,
            'content': self.content,
            'user_id': self.user_id,
            'author_name': self.user.name if self.user else (self.author_name or 'Unknown'),
            'author_role': self.user.role if self.user else None,
            'category': self.category or 'General',
            'is_anonymous': bool(self.is_anonymous),
            'images': images_list,
            'image_url': first_img,
            'image_count': image_count,
            'has_images': (image_count > 0),
            'status': self.status,
            'comments_count': len(self.comments) if ('comments' in self.__dict__ and self.comments) else (self.comments_count or 0),
            'views': self.views,
            'likes': self.likes,
            'created_at': to_myt_str(self.created_at),
            'updated_at': to_myt_str(self.updated_at)
        }

        if include_comments:
            data['comments'] = [
                comment.to_dict()
                for comment in self.comments
            ]

        return data

class ForumComment(db.Model):
    __tablename__ = 'forum_comments'

    comment_id = db.Column(db.String(50), primary_key=True)

    post_id = db.Column(
        db.String(50),
        db.ForeignKey('forum_posts.post_id', ondelete='CASCADE'),
        nullable=False
    )

    content = db.Column(db.Text, nullable=False)

    user_id = db.Column(
        db.String(50),
        db.ForeignKey('users.user_id', ondelete='SET NULL'),
        nullable=True
    )

    author_name = db.Column(db.String(100), nullable=False)

    status = db.Column(
        db.String(20),
        nullable=False,
        default='active'
    )

    parent_id = db.Column(
        db.String(50),
        db.ForeignKey('forum_comments.comment_id', ondelete='CASCADE'),
        nullable=True
    )

    is_anonymous = db.Column(
        db.Boolean,
        nullable=False,
        default=False
    )

    created_at = db.Column(
        db.DateTime,
        default=utc_now
    )

    user = db.relationship('User', foreign_keys=[user_id], lazy=True)
    replies = db.relationship(
        'ForumComment',
        backref=db.backref('parent', remote_side=[comment_id]),
        lazy=True,
        cascade='all, delete-orphan'
    )
    images = db.relationship(
        'ForumImage',
        foreign_keys='ForumImage.comment_id',
        backref='comment',
        lazy=True,
        order_by='ForumImage.display_order.asc(), ForumImage.created_at.asc()',
        cascade='all, delete-orphan'
    )

    def __init__(self, comment_id=None, post_id=None, content=None, user_id=None, author_name=None, status='active', parent_id=None, is_anonymous=False, **kwargs):
        kwargs.pop('image_url', None)
        super().__init__(
            comment_id=comment_id,
            post_id=post_id,
            content=content,
            user_id=user_id,
            author_name=author_name,
            status=status,
            parent_id=parent_id,
            is_anonymous=is_anonymous,
            **kwargs
        )

    def to_dict(self, include_images=True):
        if include_images:
            images_list = sorted(
                [img.to_dict() for img in self.images],
                key=lambda x: (x.get('display_order', 0), x.get('created_at') or '')
            ) if self.images else []
            first_img = images_list[0]['image_url'] if images_list else None
        else:
            images_list = []
            first_img = None

        return {
            'comment_id': self.comment_id,
            'id': self.comment_id,
            'post_id': self.post_id,
            'parent_id': self.parent_id,
            'is_anonymous': bool(self.is_anonymous),
            'content': self.content,
            'user_id': self.user_id,
            'author_name': self.user.name if self.user else (self.author_name or 'Unknown'),
            'author_role': self.user.role if self.user else None,
            'images': images_list,
            'image_url': first_img,
            'status': self.status,
            'created_at': to_myt_str(self.created_at)
        }

class ForumPostLike(db.Model):
    __tablename__ = 'forum_post_likes'

    post_id = db.Column(db.String(50), db.ForeignKey('forum_posts.post_id', ondelete='CASCADE'), primary_key=True)
    user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='CASCADE'), primary_key=True)
    created_at = db.Column(db.DateTime, default=utc_now)

    def to_dict(self):
        return {
            'post_id': self.post_id,
            'user_id': self.user_id,
            'created_at': to_myt_str(self.created_at)
        }

class ForumSavedPost(db.Model):
    __tablename__ = 'forum_saved_posts'

    user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='CASCADE'), primary_key=True)
    post_id = db.Column(db.String(50), db.ForeignKey('forum_posts.post_id', ondelete='CASCADE'), primary_key=True)
    created_at = db.Column(db.DateTime, default=utc_now)

    def to_dict(self):
        return {
            'user_id': self.user_id,
            'post_id': self.post_id,
            'created_at': to_myt_str(self.created_at)
        }

class ForumInteraction(db.Model):
    __tablename__ = 'forum_interactions'

    interaction_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(50), nullable=False)
    post_id = db.Column(db.String(50), nullable=False)
    category = db.Column(db.String(100), nullable=False)
    interaction_type = db.Column(db.Enum('view', 'dwell', 'like', 'save', 'reply'), nullable=False)
    dwell_seconds = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=utc_now)

    def to_dict(self):
        return {
            'interaction_id': self.interaction_id,
            'user_id': self.user_id,
            'post_id': self.post_id,
            'category': self.category,
            'interaction_type': self.interaction_type,
            'dwell_seconds': self.dwell_seconds,
            'created_at': to_myt_str(self.created_at)
        }
