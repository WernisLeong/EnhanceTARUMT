from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class LostFoundImage(db.Model):
    __tablename__ = 'lost_found_images'

    image_id = db.Column(db.String(50), primary_key=True)
    item_id = db.Column(
        db.String(50),
        db.ForeignKey('lost_found_items.item_id', ondelete='CASCADE', onupdate='CASCADE'),
        nullable=False
    )
    image_url = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utc_now)

    def __init__(self, image_id=None, item_id=None, image_url=None, **kwargs):
        super().__init__(
            image_id=image_id,
            item_id=item_id,
            image_url=image_url,
            **kwargs
        )

    def to_dict(self):
        return {
            'image_id': self.image_id,
            'id': self.image_id,
            'item_id': self.item_id,
            'image_url': self.image_url,
            'created_at': to_myt_str(self.created_at)
        }

class LostFoundItem(db.Model):
    __tablename__ = 'lost_found_items'

    item_id = db.Column(db.String(50), primary_key=True)
    user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='SET NULL'), nullable=True)
    item_type = db.Column(db.String(20), nullable=False)
    title = db.Column(db.String(150), nullable=False)
    category = db.Column(db.String(50), nullable=False)
    description = db.Column(db.Text, nullable=False)
    location = db.Column(db.String(150), nullable=False)
    date_reported = db.Column(db.String(30), nullable=False)
    status = db.Column(db.String(30), nullable=False, default='Pending')
    matched_item_id = db.Column(db.String(50), db.ForeignKey('lost_found_items.item_id', ondelete='SET NULL'), nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    user = db.relationship('User', foreign_keys=[user_id], lazy=True)
    matched_item = db.relationship('LostFoundItem', remote_side=[item_id], foreign_keys=[matched_item_id], lazy=True)
    images = db.relationship(
        'LostFoundImage',
        foreign_keys='LostFoundImage.item_id',
        backref='item',
        lazy=True,
        cascade='all, delete-orphan'
    )

    def __init__(self, item_id=None, id=None, user_id=None, author_id=None, item_type=None, title=None, category=None, description=None, location=None, date_reported=None, image_url=None, status='Pending', matched_item_id=None, **kwargs):

        super().__init__(
            item_id=item_id or id,
            user_id=user_id or author_id,
            item_type=item_type,
            title=title,
            category=category,
            description=description,
            location=location,
            date_reported=date_reported,
            status=status,
            matched_item_id=matched_item_id,
            **kwargs
        )

    def to_dict(self, include_matched=True, include_images=True):
        user_name = self.user.name if self.user else 'Unknown'
        user_email = self.user.email if self.user else 'N/A'
        user_dept = self.user.department if self.user else 'N/A'
        user_role = self.user.role if self.user else 'N/A'

        if include_images:
            images_list = [img.to_dict() for img in self.images] if self.images else []
            first_img_url = images_list[0]['image_url'] if images_list else ''
        else:
            images_list = []
            first_img_url = ''

        image_count = len(self.images) if self.images else 0

        data = {
            'item_id': self.item_id,
            'id': self.item_id,
            'user_id': self.user_id,
            'item_type': self.item_type,
            'title': self.title,
            'category': self.category,
            'description': self.description,
            'location': self.location,
            'date_reported': self.date_reported,
            'images': images_list,
            'image_url': first_img_url,
            'image_count': image_count,
            'has_images': (image_count > 0),
            'status': self.status,
            'reporter_name': user_name,
            'reporter_email': user_email,
            'user_name': user_name,
            'user_email': user_email,
            'department': user_dept,
            'role': user_role,
            'matched_item_id': self.matched_item_id,
            'created_at': to_myt_str(self.created_at),
            'updated_at': to_myt_str(self.updated_at)
        }

        if include_matched and self.matched_item_id:
            matched = LostFoundItem.query.get(str(self.matched_item_id))
            if matched:
                data['matched_item'] = matched.to_dict(include_matched=False, include_images=include_images)
            else:
                data['matched_item'] = None
        else:
            data['matched_item'] = None

        return data

class ItemMatchResult(db.Model):
    __tablename__ = 'item_match_results'

    match_id = db.Column(db.String(50), primary_key=True)
    lost_item_id = db.Column(db.String(50), db.ForeignKey('lost_found_items.item_id', ondelete='CASCADE'), nullable=False)
    found_item_id = db.Column(db.String(50), db.ForeignKey('lost_found_items.item_id', ondelete='CASCADE'), nullable=False)
    similarity_score = db.Column(db.Float, nullable=False)
    match_status = db.Column(db.String(30), nullable=False, default='Potential')
    created_at = db.Column(db.DateTime, default=utc_now)

    lost_item = db.relationship('LostFoundItem', foreign_keys=[lost_item_id], lazy=True)
    found_item = db.relationship('LostFoundItem', foreign_keys=[found_item_id], lazy=True)

    def __init__(self, match_id=None, lost_item_id=None, found_item_id=None, similarity_score=None, match_status='Potential', **kwargs):
        super().__init__(
            match_id=match_id,
            lost_item_id=lost_item_id,
            found_item_id=found_item_id,
            similarity_score=similarity_score,
            match_status=match_status,
            **kwargs
        )

    def to_dict(self):
        return {
            'match_id': self.match_id,
            'lost_item_id': self.lost_item_id,
            'found_item_id': self.found_item_id,
            'similarity_score': round(self.similarity_score * 100, 1),
            'raw_score': self.similarity_score,
            'match_status': self.match_status,
            'lost_item': self.lost_item.to_dict() if self.lost_item else None,
            'found_item': self.found_item.to_dict() if self.found_item else None,
            'created_at': to_myt_str(self.created_at)
        }
