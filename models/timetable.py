from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class TimetableSlot(db.Model):
    __tablename__ = 'timetable_slots'

    slot_id = db.Column(db.String(50), primary_key=True)
    staff_user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='SET NULL'), nullable=True)
    day_of_week = db.Column(db.String(20), nullable=False)
    time_slot = db.Column(db.String(50), nullable=False)
    course_code = db.Column(db.String(30), nullable=False)
    subject = db.Column(db.String(150), nullable=False)
    class_group = db.Column(db.String(50), nullable=False)
    room = db.Column(db.String(50), nullable=False)
    type = db.Column(db.String(50), nullable=False, default='Lecture')
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    staff = db.relationship('User', foreign_keys=[staff_user_id], lazy=True)

    def __init__(self, slot_id=None, id=None, staff_user_id=None, day_of_week=None, time_slot=None, course_code=None, subject=None, class_group=None, room=None, type='Lecture', **kwargs):
        super().__init__(
            slot_id=slot_id or id,
            staff_user_id=staff_user_id,
            day_of_week=day_of_week,
            time_slot=time_slot,
            course_code=course_code,
            subject=subject,
            class_group=class_group,
            room=room,
            type=type,
            **kwargs
        )

    def to_dict(self):
        return {
            'slot_id': self.slot_id,
            'staff_user_id': self.staff_user_id,
            'staff_name': self.staff.name if self.staff else None,
            'day_of_week': self.day_of_week,
            'time_slot': self.time_slot,
            'course_code': self.course_code,
            'subject': self.subject,
            'class_group': self.class_group,
            'room': self.room,
            'type': self.type,
            'created_at': to_myt_str(self.created_at),
            'updated_at': to_myt_str(self.updated_at)
        }

class StudentTimetableEnrolment(db.Model):
    __tablename__ = 'student_timetable_enrolments'

    enrolment_id = db.Column(db.String(50), primary_key=True)
    student_user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='CASCADE'), nullable=False)
    slot_id = db.Column(db.String(50), db.ForeignKey('timetable_slots.slot_id', ondelete='CASCADE'), nullable=False)
    created_at = db.Column(db.DateTime, default=utc_now)

    student = db.relationship('User', foreign_keys=[student_user_id], lazy=True)
    slot = db.relationship('TimetableSlot', foreign_keys=[slot_id], lazy=True)

    def __init__(self, enrolment_id=None, student_user_id=None, slot_id=None, **kwargs):
        super().__init__(
            enrolment_id=enrolment_id,
            student_user_id=student_user_id,
            slot_id=slot_id,
            **kwargs
        )

    def to_dict(self):
        return {
            'enrolment_id': self.enrolment_id,
            'student_user_id': self.student_user_id,
            'student_name': self.student.name if self.student else None,
            'slot_id': self.slot_id,
            'slot': self.slot.to_dict() if self.slot else None,
            'created_at': to_myt_str(self.created_at)
        }
