import re
from datetime import datetime
from utils.timezone import utc_now, myt_now
from models.replacement_class import ReplacementClassRequest
from models.timetable import TimetableSlot
from models.user import User
from database.connection import db
from services.activity_log_service import ActivityLogService
from services.firebase_service import FirebaseService

class ReplacementService:

    @staticmethod
    def parse_single_time(t_str):
        if not t_str:
            return None
        t_clean = t_str.strip().upper()
        formats = ['%H:%M', '%I:%M %p', '%I:%M%p', '%I %p', '%H']
        for fmt in formats:
            try:
                dt = datetime.strptime(t_clean, fmt)
                return dt.hour * 60 + dt.minute
            except ValueError:
                continue
        m = re.match(r'^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$', t_clean)
        if m:
            hr = int(m.group(1))
            mn = int(m.group(2) or 0)
            ampm = m.group(3)
            if ampm == 'PM' and hr < 12:
                hr += 12
            elif ampm == 'AM' and hr == 12:
                hr = 0
            return hr * 60 + mn
        return None

    @staticmethod
    def parse_time_range(range_str):
        if not range_str:
            return None, None
        parts = re.split(r'\s*(?:[-–—]|\bto\b)\s*', str(range_str).strip(), maxsplit=1)
        if len(parts) != 2:
            return None, None
        s = ReplacementService.parse_single_time(parts[0])
        e = ReplacementService.parse_single_time(parts[1])
        return s, e

    @staticmethod
    def times_overlap(range1, range2):
        s1, e1 = ReplacementService.parse_time_range(range1)
        s2, e2 = ReplacementService.parse_time_range(range2)
        if s1 is None or e1 is None or s2 is None or e2 is None:
            return False

        return s1 < e2 and e1 > s2

    @staticmethod
    def normalize_room(venue):
        if not venue:
            return ""
        v = str(venue).strip().lower()

        v = v.split(',')[0].strip()

        v = re.sub(r'\s+(main\s+hall|main\s+block|auditorium|theatre|block\s+[a-z0-9]+)$', '', v, flags=re.IGNORECASE)

        v = re.sub(r'^(dk)\s*(\d+)$', r'\1\2', v, flags=re.IGNORECASE)
        v = re.sub(r'\s+', ' ', v).strip()
        return v

    @staticmethod
    def rooms_match(room1, room2):
        n1 = ReplacementService.normalize_room(room1)
        n2 = ReplacementService.normalize_room(room2)
        if not n1 or not n2:
            return False
        return n1 == n2

    @staticmethod
    def parse_date(date_str):
        if not date_str:
            return None
        d_clean = str(date_str).strip()
        formats = ['%Y-%m-%d', '%d/%m/%Y', '%Y/%m/%d', '%d-%m-%Y', '%Y.%m.%d']
        for fmt in formats:
            try:
                return datetime.strptime(d_clean, fmt)
            except ValueError:
                continue
        return None

    @staticmethod
    def check_conflict(request_or_id):

        if isinstance(request_or_id, ReplacementClassRequest):
            req = request_or_id
        else:
            req = ReplacementService._find_request(request_or_id)

        if not req:
            return None

        req_id = req.request_id
        target_venue = req.venue
        target_date_str = req.replacement_date
        target_time_str = req.replacement_time

        if not target_date_str or not target_time_str or not target_venue:
            return None

        date_obj = ReplacementService.parse_date(target_date_str)
        target_day_of_week = date_obj.strftime('%A') if date_obj else None

        if target_day_of_week:
            slots = TimetableSlot.query.all()
            for slot in slots:
                if not slot.day_of_week or not slot.room or not slot.time_slot:
                    continue

                if slot.day_of_week.strip().lower() != target_day_of_week.lower():
                    continue

                if not ReplacementService.rooms_match(slot.room, target_venue):
                    continue

                if not ReplacementService.times_overlap(slot.time_slot, target_time_str):
                    continue

                rescheduled = ReplacementClassRequest.query.filter(
                    ReplacementClassRequest.slot_id == slot.slot_id,
                    ReplacementClassRequest.original_date == target_date_str,
                    ReplacementClassRequest.status == 'Approved'
                ).first()

                if rescheduled:

                    continue

                staff_name = slot.staff.name if slot.staff else (slot.staff_user_id or "Assigned Lecturer")
                return {
                    'conflict_type': 'TIMETABLE_SLOT',
                    'title': 'Existing Timetable Class Conflict',
                    'conflicting_id': slot.slot_id,
                    'venue': slot.room,
                    'requested_venue': target_venue,
                    'date': target_date_str,
                    'day_of_week': slot.day_of_week,
                    'time_slot': slot.time_slot,
                    'requested_time': target_time_str,
                    'course_code': slot.course_code,
                    'course_name': slot.subject,
                    'class_group': slot.class_group,
                    'class_type': slot.type,
                    'staff_name': staff_name,
                    'message': (
                        f"Classroom conflict detected: Venue '{slot.room}' is already occupied on "
                        f"{slot.day_of_week} ({target_date_str}) from {slot.time_slot} by regular class "
                        f"{slot.course_code}: {slot.subject} ({slot.class_group}, {slot.type}) "
                        f"conducted by {staff_name}."
                    )
                }

        approved_reqs = ReplacementClassRequest.query.filter(
            ReplacementClassRequest.status == 'Approved',
            ReplacementClassRequest.request_id != req_id
        ).all()

        for other in approved_reqs:
            if not other.replacement_date or not other.replacement_time or not other.venue:
                continue

            if other.replacement_date.strip() != target_date_str.strip():
                continue

            if not ReplacementService.rooms_match(other.venue, target_venue):
                continue

            if not ReplacementService.times_overlap(other.replacement_time, target_time_str):
                continue

            other_staff = other.staff_name or (other.user.name if other.user else "Assigned Lecturer")
            return {
                'conflict_type': 'APPROVED_REPLACEMENT',
                'title': 'Approved Replacement Class Conflict',
                'conflicting_id': other.request_id,
                'venue': other.venue,
                'requested_venue': target_venue,
                'date': target_date_str,
                'time_slot': other.replacement_time,
                'requested_time': target_time_str,
                'course_code': other.course_code,
                'course_name': other.course_name,
                'staff_name': other_staff,
                'message': (
                    f"Classroom conflict detected: Venue '{other.venue}' has already been booked by another "
                    f"approved replacement class on {target_date_str} from "
                    f"{other.replacement_time} ({other.course_code}: {other.course_name}, Lecturer: {other_staff})."
                )
            }

        return None

    @staticmethod
    def get_all_requests():
        from sqlalchemy.orm import joinedload
        requests = ReplacementClassRequest.query.options(
            joinedload(ReplacementClassRequest.user)
        ).order_by(ReplacementClassRequest.request_id.desc()).all()
        return [r.to_dict() for r in requests]

    @staticmethod
    def _find_request(request_id):
        sid = str(request_id).strip()
        req = ReplacementClassRequest.query.get(sid)
        if not req and sid.isdigit():
            padded = f"REQ{int(sid):07d}"
            req = ReplacementClassRequest.query.get(padded)
        return req

    @staticmethod
    def get_request_by_id(request_id):
        req = ReplacementService._find_request(request_id)
        return req.to_dict() if req else None

    @staticmethod
    def is_request_expired(req):
        """Returns True if the proposed replacement date/time has already passed in MYT."""
        if not req or not req.replacement_date:
            return False
        date_obj = ReplacementService.parse_date(req.replacement_date)
        if not date_obj:
            return False
        now = myt_now()
        today = now.date()
        prop_date = date_obj.date()
        if prop_date < today:
            return True
        if prop_date == today:
            _, end_min = ReplacementService.parse_time_range(req.replacement_time)
            if end_min is not None:
                now_min = now.hour * 60 + now.minute
                if now_min >= end_min:
                    return True
        return False

    @staticmethod
    def update_request_status(request_id, status, admin_name="Administrator", remarks="", admin_id=None):
        if status not in ['Approved', 'Rejected', 'Pending']:
            return None, "Invalid status. Must be 'Approved', 'Rejected', or 'Pending'."

        # Always revalidate latest database status before processing to prevent race conditions & conflicts
        try:
            db.session.expire_all()
        except Exception:
            pass

        req = ReplacementService._find_request(request_id)
        if not req:
            return None, "Replacement class request not found."

        try:
            db.session.refresh(req)
        except Exception:
            pass

        if req.status in ['Approved', 'Rejected', 'Cancelled', 'Canceled']:
            reviewer = f" by {req.reviewed_by}" if req.reviewed_by else ""
            return None, f"Replacement class request #{req.request_id} has already been {req.status}{reviewer} and cannot be modified."

        if ReplacementService.is_request_expired(req):
            return None, f"Replacement class request #{req.request_id} has expired (proposed date {req.replacement_date} has already passed) and can no longer be approved or rejected."

        if status == 'Approved':
            conflict = ReplacementService.check_conflict(req)
            if conflict:
                return None, conflict['message']

        req.status = status
        req.reviewed_by = admin_name
        if remarks:
            req.remarks = remarks
        req.updated_at = utc_now()

        db.session.commit()

        req_dict = req.to_dict()

        ActivityLogService.log_action(
            admin_name,
            'REPLACEMENT_REVIEW',
            f"Reviewed replacement request ID #{req.request_id} for course '{req.course_code}' ({req.staff_name}) -> Status set to '{status}'.",
            user_id=admin_id
        )

        now_str = myt_now().strftime('%Y-%m-%d %H:%M:%S')
        FirebaseService.sync_status_update('replacement_class_requests', req.request_id, {
            'request_id': req.request_id,
            'id': req.request_id,
            'status': req.status,
            'reviewed_by': req.reviewed_by,
            'admin_name': admin_name,
            'admin_id': admin_id,
            'staff_user_id': getattr(req, 'user_id', None) or getattr(req, 'staff_id', None),
            'course_code': req.course_code,
            'staff_name': req.staff_name,
            'updated_at': now_str
        })

        return req_dict, None
