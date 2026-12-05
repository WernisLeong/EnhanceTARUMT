from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class AttendanceSession(db.Model):
    __tablename__ = 'attendance_sessions'

    session_id = db.Column(db.String(50), primary_key=True)
    slot_id = db.Column(db.String(50), db.ForeignKey('timetable_slots.slot_id', ondelete='CASCADE'), nullable=False)
    staff_user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='SET NULL'), nullable=True)
    session_date = db.Column(db.Date, nullable=False)
    attendance_code = db.Column(db.String(6), nullable=False)
    created_at = db.Column(db.DateTime, default=utc_now)
    expires_at = db.Column(db.DateTime, nullable=True)
    status = db.Column(db.String(20), nullable=False, default='Active')

    slot = db.relationship('TimetableSlot', foreign_keys=[slot_id], lazy=True)
    staff = db.relationship('User', foreign_keys=[staff_user_id], lazy=True)

    def __init__(self, session_id=None, id=None, slot_id=None, staff_user_id=None, session_date=None, attendance_code=None, created_at=None, expires_at=None, status='Active', **kwargs):
        super().__init__(
            session_id=session_id or id,
            slot_id=slot_id,
            staff_user_id=staff_user_id,
            session_date=session_date,
            attendance_code=attendance_code,
            created_at=created_at or utc_now(),
            expires_at=expires_at,
            status=status,
            **kwargs
        )

    def to_dict(self):
        return {
            'session_id': self.session_id,
            'slot_id': self.slot_id,
            'staff_user_id': self.staff_user_id,
            'staff_name': self.staff.name if self.staff else None,
            'session_date': self.session_date.strftime('%Y-%m-%d') if self.session_date else None,
            'attendance_code': self.attendance_code,
            'created_at': to_myt_str(self.created_at),
            'expires_at': to_myt_str(self.expires_at),
            'status': self.status
        }

class StudentAttendanceRecord(db.Model):
    __tablename__ = 'student_attendance_records'

    record_id = db.Column(db.String(50), primary_key=True)
    slot_id = db.Column(db.String(50), db.ForeignKey('timetable_slots.slot_id', ondelete='CASCADE'), nullable=False)
    session_date = db.Column(db.Date, nullable=False)
    student_user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='CASCADE'), nullable=False)
    code_used = db.Column(db.String(6), nullable=True)
    status = db.Column(db.String(20), nullable=False, default='Present')
    marked_at = db.Column(db.DateTime, default=utc_now)
    remark = db.Column(db.String(255), nullable=True)

    slot = db.relationship('TimetableSlot', foreign_keys=[slot_id], lazy=True)
    student = db.relationship('User', foreign_keys=[student_user_id], lazy=True)

    def __init__(self, record_id=None, slot_id=None, session_date=None, student_user_id=None, code_used=None, status='Present', marked_at=None, remark=None, **kwargs):
        super().__init__(
            record_id=record_id,
            slot_id=slot_id,
            session_date=session_date,
            student_user_id=student_user_id,
            code_used=code_used,
            status=status,
            marked_at=marked_at or utc_now(),
            remark=remark,
            **kwargs
        )

    def to_dict(self):
        return {
            'record_id': self.record_id,
            'slot_id': self.slot_id,
            'session_date': self.session_date.strftime('%Y-%m-%d') if self.session_date else None,
            'student_user_id': self.student_user_id,
            'student_name': self.student.name if self.student else None,
            'code_used': self.code_used,
            'status': self.status,
            'marked_at': to_myt_str(self.marked_at),
            'remark': self.remark or ''
        }
