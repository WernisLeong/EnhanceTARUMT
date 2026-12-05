from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class ReplacementClassRequest(db.Model):
    __tablename__ = 'replacement_class_requests'

    request_id = db.Column(db.String(50), primary_key=True)
    user_id = db.Column(db.String(50), db.ForeignKey('users.user_id', ondelete='SET NULL'), nullable=True)
    slot_id = db.Column(db.String(50), db.ForeignKey('timetable_slots.slot_id', ondelete='SET NULL'), nullable=True)
    week_number = db.Column(db.Integer, nullable=True)
    staff_name = db.Column(db.String(100), nullable=False)
    course_code = db.Column(db.String(30), nullable=False)
    course_name = db.Column(db.String(150), nullable=False)
    original_date = db.Column(db.String(20), nullable=False)
    original_time = db.Column(db.String(30), nullable=False)
    replacement_date = db.Column(db.String(20), nullable=False)
    replacement_time = db.Column(db.String(30), nullable=False)
    venue = db.Column(db.String(100), nullable=False)
    reason = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(20), nullable=False, default='Pending')
    reviewed_by = db.Column(db.String(100), nullable=True)
    remarks = db.Column(db.Text, nullable=True)
    supporting_document = db.Column(db.String(255), nullable=True)
    pdf_document = db.Column(db.String(255), nullable=True)
    document_url = db.Column(db.String(255), nullable=True)
    document_data = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    user = db.relationship('User', foreign_keys=[user_id], lazy=True)
    timetable_slot = db.relationship('TimetableSlot', foreign_keys=[slot_id], lazy=True)

    def __init__(self, request_id=None, id=None, user_id=None, staff_id=None, slot_id=None, week_number=None, staff_name=None, course_code=None, course_name=None, original_date=None, original_time=None, replacement_date=None, replacement_time=None, venue=None, reason=None, status='Pending', reviewed_by=None, remarks=None, supporting_document=None, pdf_document=None, document_url=None, document_data=None, **kwargs):
        super().__init__(
            request_id=request_id,
            user_id=user_id,
            slot_id=slot_id,
            week_number=week_number,
            staff_name=staff_name,
            course_code=course_code,
            course_name=course_name,
            original_date=original_date,
            original_time=original_time,
            replacement_date=replacement_date,
            replacement_time=replacement_time,
            venue=venue,
            reason=reason,
            status=status,
            reviewed_by=reviewed_by,
            remarks=remarks,
            supporting_document=supporting_document,
            pdf_document=pdf_document,
            document_url=document_url,
            document_data=document_data,
            **kwargs
        )

    def to_dict(self):
        return {
            'request_id': self.request_id,
            'id': self.request_id,
            'user_id': self.user_id,
            'slot_id': self.slot_id,
            'week_number': self.week_number,
            'week': self.week_number,
            'staff_name': self.user.name if self.user else 'Unknown',
            'course_code': self.course_code,
            'course_name': self.course_name,
            'original_date': self.original_date,
            'original_time': self.original_time,
            'replacement_date': self.replacement_date,
            'replacement_time': self.replacement_time,
            'venue': self.venue,
            'reason': self.reason,
            'status': self.status,
            'reviewed_by': self.reviewed_by or 'Unreviewed',
            'remarks': self.remarks or '',
            'supporting_document': self.supporting_document,
            'pdf_document': self.pdf_document,
            'document_url': self.document_url,
            'document_data': self.document_data,
            'created_at': to_myt_str(self.created_at),
            'updated_at': to_myt_str(self.updated_at)
        }
