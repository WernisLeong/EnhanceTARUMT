from datetime import datetime
from database.connection import db
from utils.timezone import utc_now, to_myt_str

class LeaveApplication(db.Model):
    __tablename__ = 'leave_applications'

    application_id = db.Column(db.String(50), primary_key=True)
    student_id = db.Column(db.String(50), nullable=False)
    student_name = db.Column(db.String(100), nullable=False)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    reason_category = db.Column(db.String(50), nullable=False, default='Medical')
    reason = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(20), nullable=False, default='Pending')
    supporting_document = db.Column(db.String(255), nullable=True)
    document_data = db.Column(db.Text, nullable=True)
    admin_remarks = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    def __init__(self, application_id=None, student_id=None, student_name=None, start_date=None, end_date=None, reason_category='Medical', reason=None, status='Pending', supporting_document=None, document_data=None, admin_remarks=None, **kwargs):
        super().__init__(
            application_id=application_id,
            student_id=student_id,
            student_name=student_name,
            start_date=start_date,
            end_date=end_date,
            reason_category=reason_category,
            reason=reason,
            status=status,
            supporting_document=supporting_document,
            document_data=document_data,
            admin_remarks=admin_remarks,
            **kwargs
        )

    def to_dict(self):
        return {
            'application_id': self.application_id,
            'id': self.application_id,
            'student_id': self.student_id,
            'student_name': self.student_name,
            'start_date': self.start_date.strftime('%Y-%m-%d') if self.start_date else None,
            'end_date': self.end_date.strftime('%Y-%m-%d') if self.end_date else None,
            'reason_category': self.reason_category,
            'reason': self.reason,
            'status': self.status,
            'supporting_document': self.supporting_document,
            'document_data': self.document_data,
            'admin_remarks': self.admin_remarks or '',
            'created_at': to_myt_str(self.created_at),
            'updated_at': to_myt_str(self.updated_at)
        }
