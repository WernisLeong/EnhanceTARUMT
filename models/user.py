from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class User(db.Model):
    __tablename__ = 'users'

    user_id = db.Column(db.String(50), primary_key=True)
    firebase_uid = db.Column(db.String(128), unique=True, nullable=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    role = db.Column(db.String(50), nullable=False, default='Student')
    status = db.Column(db.String(20), nullable=False, default='active')
    department = db.Column(db.String(100), nullable=False)
    course = db.Column(db.String(50), nullable=True)
    year = db.Column(db.Integer, nullable=True)
    semester = db.Column(db.Integer, nullable=True)
    batch = db.Column(db.String(20), nullable=True)
    group = db.Column(db.String(20), nullable=True)
    permissions = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    def __init__(self, user_id=None, name=None, email=None, role='Student', status='active', department=None, permissions=None, firebase_uid=None, course=None, year=None, semester=None, batch=None, group=None, **kwargs):
        super().__init__(
            user_id=user_id,
            name=name,
            email=email,
            role=role,
            status=status,
            department=department,
            course=course,
            year=year,
            semester=semester,
            batch=batch,
            group=group,
            permissions=permissions,
            firebase_uid=firebase_uid,
            **kwargs
        )

    def to_dict(self):
        return {
            'user_id': self.user_id,
            'id': self.user_id,
            'role_id': self.user_id,
            'firebase_uid': self.firebase_uid,
            'name': self.name,
            'email': self.email,
            'role': self.role,
            'status': self.status,
            'department': self.department or 'N/A',
            'course': self.course or '',
            'year': self.year,
            'semester': self.semester,
            'batch': self.batch or '',
            'group': self.group or '',
            'permissions': self.permissions or '',
            'created_at': to_myt_str(self.created_at),
            'updated_at': to_myt_str(self.updated_at)
        }
