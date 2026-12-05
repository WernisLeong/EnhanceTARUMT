from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class AdminActivityLog(db.Model):
    __tablename__ = 'admin_activity_logs'

    log_id = db.Column(db.String(50), primary_key=True)
    user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='SET NULL'), nullable=True)
    admin_name = db.Column(db.String(100), nullable=False)
    admin_role = db.Column(db.String(50), nullable=False, default='Admin')
    action_type = db.Column(db.String(50), nullable=False)
    description = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utc_now)

    user = db.relationship('User', backref=db.backref('activity_logs', lazy=True))

    def __init__(self, log_id=None, user_id=None, admin_name=None, admin_role='Admin', action_type=None, description=None, created_at=None, **kwargs):
        super().__init__(
            log_id=log_id,
            user_id=user_id,
            admin_name=admin_name or 'System Admin',
            admin_role=admin_role or 'Admin',
            action_type=action_type or 'GENERAL_ACTION',
            description=description or '',
            created_at=created_at or utc_now(),
            **kwargs
        )

    def to_dict(self):
        return {
            'log_id': self.log_id,
            'id': self.log_id,
            'user_id': self.user_id,
            'admin_id': self.user_id,
            'admin_email': self.user.email if self.user else None,
            'admin_name': self.user.name if self.user else (self.admin_name or 'System Admin'),
            'admin_role': self.user.role if self.user else (self.admin_role or 'Admin'),
            'action_type': self.action_type,
            'description': self.description,
            'created_at': to_myt_str(self.created_at)
        }
