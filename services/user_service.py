from models.user import User
from database.connection import db
from services.activity_log_service import ActivityLogService
from services.firebase_service import FirebaseService
from datetime import datetime
from utils.timezone import utc_now, myt_now

class UserService:

    @staticmethod
    def get_all_users():
        users = User.query.order_by(User.user_id.desc()).all()
        return [u.to_dict() for u in users]

    @staticmethod
    def get_user_by_id(user_id):
        user = User.query.get(str(user_id))
        return user.to_dict() if user else None

    ALLOWED_EMAIL_DOMAINS = (
        'tarc.edu.my',
        'student.tarc.edu.my',
    )

    @staticmethod
    def validate_tarumt_email(email_raw):
        """
        Validates email syntax and restricts to official TAR UMT domains:
        @tarc.edu.my and @student.tarc.edu.my
        """
        import re
        email = str(email_raw or '').strip()
        if not email or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
            return False, "Invalid email format. Please enter a valid email address (e.g. name@tarc.edu.my or name@student.tarc.edu.my)."
        domain = email.rsplit('@', 1)[1].lower()
        if domain not in UserService.ALLOWED_EMAIL_DOMAINS:
            return False, "Only @tarc.edu.my or @student.tarc.edu.my email addresses are allowed."
        return True, email

    @staticmethod
    def validate_and_format_student_fields(year_raw, semester_raw, batch_raw, group_raw, required=True):
        """
        Validates numeric format for Student academic cohort fields:
        - year: digits only, integer 1..5
        - semester: digits only, integer 1..3
        - batch: digits only, 4..6 digits (e.g. 2025 or 202506)
        - group: positive integer (e.g. '1', 'Group 1', 'G1') -> normalized to 'Group <n>'
        Returns: (ok, result_dict_or_error_msg)
        """
        import re

        def clean_num_str(val):
            if val is None:
                return ''
            s = str(val).strip()
            if s.lower() in ('nan', 'none', ''):
                return ''
            # Handle Excel integer floats like '202506.0' or '1.0'
            if re.fullmatch(r'\d+\.0+', s):
                s = s.split('.')[0]
            return s

        y_str = clean_num_str(year_raw)
        s_str = clean_num_str(semester_raw)
        b_str = clean_num_str(batch_raw)
        g_str = clean_num_str(group_raw)

        if required:
            missing = []
            if not y_str: missing.append("Study Year")
            if not s_str: missing.append("Semester")
            if not b_str: missing.append("Intake Batch")
            if not g_str: missing.append("Tutorial Group")
            if missing:
                return False, f"Missing required student field(s): {', '.join(missing)}."

        year_val = None
        if y_str:
            if not re.fullmatch(r'\d+', y_str) or not (1 <= int(y_str) <= 5):
                return False, "Study Year must be a valid number between 1 and 5."
            year_val = int(y_str)

        sem_val = None
        if s_str:
            if not re.fullmatch(r'\d+', s_str) or not (1 <= int(s_str) <= 3):
                return False, "Semester must be a valid number between 1 and 3."
            sem_val = int(s_str)

        batch_val = None
        if b_str:
            if not re.fullmatch(r'\d{6}', b_str):
                return False, "Intake Batch must be exactly 6 digits (e.g. 202506)."
            batch_val = b_str

        group_val = None
        if g_str:
            # Accept pure positive integer ('1'), 'Group 1', or 'G1' -> always store as 'Group <n>'
            m = re.fullmatch(r'(?:(?:group\s*)|g)?([1-9]\d*)', g_str, flags=re.IGNORECASE)
            if not m:
                return False, "Tutorial Group must be a valid positive number (e.g. 1, 2, 3)."
            group_val = f"Group {int(m.group(1))}"

        return True, {
            'year': year_val,
            'semester': sem_val,
            'batch': batch_val,
            'group': group_val
        }

    @staticmethod
    def update_user_info(user_id, data, operator_name=None, operator_id=None, operator_role=None):
        user = User.query.get(str(user_id))
        if not user:
            return None, "User not found."

        if 'name' in data and data['name']: user.name = data['name'].strip()
        if 'department' in data and data['department']: user.department = data['department'].strip()
        role_permissions_map = {
            'Super Admin': 'SUPERADMIN_ACCESS',
            'Admin': 'ADMIN_ACCESS',
            'Staff': 'STAFF_ACCESS',
            'Student': 'STUDENT_ACCESS'
        }
        if 'role' in data and data['role']:
            user.role = data['role'].strip()
            if 'permissions' not in data or not data['permissions']:
                user.permissions = role_permissions_map.get(user.role, 'STUDENT_ACCESS')
        if 'permissions' in data and data['permissions']:
            user.permissions = data['permissions']
        if 'course' in data:
            c_input = str(data['course'] or '').strip() or None
            if c_input:
                cur_dept = data.get('department') or user.department
                cur_role = data.get('role') or user.role
                if cur_role in ('Student', 'Staff'):
                    valid_course, course_res = UserService.validate_course_for_department(cur_dept, c_input)
                    if not valid_course:
                        return None, course_res
                    user.course = course_res
                else:
                    user.course = None
            else:
                user.course = None

        cur_role = data.get('role') or user.role
        has_cohort_keys = any(k in data for k in ('year', 'semester', 'batch', 'group'))
        if cur_role == 'Student' and has_cohort_keys:
            ok_stu, stu_res = UserService.validate_and_format_student_fields(
                data.get('year', user.year),
                data.get('semester', user.semester),
                data.get('batch', user.batch),
                data.get('group', user.group),
                required=False
            )
            if not ok_stu:
                return None, stu_res
            if 'year' in data: user.year = stu_res['year']
            if 'semester' in data: user.semester = stu_res['semester']
            if 'batch' in data: user.batch = stu_res['batch']
            if 'group' in data: user.group = stu_res['group']
        elif cur_role != 'Student' and has_cohort_keys:
            user.year = None
            user.semester = None
            user.batch = None
            user.group = None
        if 'permissions' in data: user.permissions = data['permissions']
        if 'password' in data and str(data['password']).strip():

            FirebaseService.update_firebase_password(user.firebase_uid or user.email, str(data['password']).strip())
        if 'status' in data and data['status'] in ['active', 'deactivated']:
            user.status = data['status']

        user.updated_at = utc_now()
        db.session.commit()

        ActivityLogService.log_action(
            admin_name=operator_name or 'System Super Administrator',
            action_type='USER_UPDATE',
            description=f"Updated user account profile for {user.name} ({user.user_id}).",
            admin_role=operator_role or 'Super Admin',
            user_id=operator_id
        )

        user_sync_data = {
            'user_id': user.user_id,
            'id': user.user_id,
            'role_id': user.user_id,
            'firebase_uid': user.firebase_uid,
            'email': user.email,
            'name': user.name,
            'role': user.role,
            'status': user.status,
            'department': user.department,
            'course': user.course or '',
            'year': user.year,
            'semester': user.semester,
            'batch': user.batch or '',
            'group': user.group or '',
            'permissions': user.permissions or ''
        }
        FirebaseService.sync_status_update('users', user.user_id, user_sync_data)

        return user.to_dict(), None

    DEPARTMENT_FACULTY_COURSES = {
        "FOCS": ["DFT", "DCS", "DIS", "RSD", "RDS", "RIS", "RST", "REI", "RMM", "FOCS"],
        "FOAS": ["DFD", "DAC", "DSP", "RBS", "RFD", "RAN", "RNT", "RSE", "FOAS"],
        "FOBE": ["DQS", "DRE", "DAR", "DCM", "RQS", "RRE", "RCM", "RIA", "RAR", "FOBE"],
        "FCCI": ["DMC", "DGD", "DMD", "DFN", "RBC", "RJN", "RPR", "RAD", "RGD", "RMD", "FCCI"],
        "FSSH": ["DCO", "DEH", "DET", "DEC", "RPY", "RED", "REE", "RHM", "RTM", "REC", "FSSH"],
        "CPUS": ["FSP", "FAP", "FBP", "FCP", "CPUS"]
    }

    @staticmethod
    def get_faculty_code_from_department(department):
        if not department:
            return None
        dept_upper = str(department).upper()
        for code in ["FOCS", "FOAS", "FOBE", "FCCI", "FSSH", "CPUS"]:
            if code in dept_upper:
                return code
        return None

    @staticmethod
    def validate_course_for_department(department, course):
        if not course:
            return True, None
        fac_code = UserService.get_faculty_code_from_department(department)
        if not fac_code:
            return False, f"Administrative department '{department}' does not offer academic programmes. Course must be left empty."

        c_str = str(course).strip()
        if ' - ' in c_str:
            c_code = c_str.split(' - ')[0].strip().upper()
        elif ' — ' in c_str:
            c_code = c_str.split(' — ')[0].strip().upper()
        else:
            c_code = c_str.upper()

        allowed_courses = UserService.DEPARTMENT_FACULTY_COURSES.get(fac_code, [])
        if c_code not in allowed_courses:
            return False, f"Course '{c_code}' does not belong to {fac_code} ('{department}'). Allowed courses: {', '.join(allowed_courses)}."
        return True, c_code

    @staticmethod
    def generate_user_id(role, batch=None):

        all_users = User.query.all()
        existing = [u for u in all_users if u.role == role]

        if role in ['Admin', 'Super Admin']:

            nums = []
            for u in all_users:
                uid = str(u.user_id or '')
                if uid.startswith('A') and uid[1:].isdigit():
                    try: nums.append(int(uid[1:]))
                    except: pass
            next_num = max(nums, default=0) + 1
            while User.query.get(f'A{next_num:04d}'):
                next_num += 1
            return f'A{next_num:04d}'

        elif role == 'Staff':

            nums = []
            for u in all_users:
                uid = str(u.user_id or '')
                if uid.startswith('S') and uid[1:].isdigit():
                    try: nums.append(int(uid[1:]))
                    except: pass
            next_num = max(nums, default=0) + 1
            while User.query.get(f'S{next_num:04d}'):
                next_num += 1
            return f'S{next_num:04d}'

        elif role == 'Student':

            year_prefix = None
            if batch:
                import re
                digits = re.findall(r'\d+', str(batch).strip())
                if digits:
                    d_str = ''.join(digits)
                    if len(d_str) >= 4 and d_str.startswith('20'):
                        year_prefix = d_str[2:4]
                    elif len(d_str) >= 2:
                        year_prefix = d_str[:2]

            if not year_prefix:
                year_prefix = myt_now().strftime('%y')

            existing_ids = {str(u.user_id) for u in all_users if u.user_id}
            nums = []
            for u in all_users:
                uid = str(u.user_id or '')
                if len(uid) == 7 and uid.isdigit() and uid.startswith(year_prefix):
                    try: nums.append(int(uid[2:]))
                    except: pass

            # Sequential numbering starts from 00001 (e.g. 2500001).
            # If historical test users used the old 9000+ offset, ignore them and start from 00001.
            normal_nums = [n for n in nums if n < 9000]
            if normal_nums:
                next_num = max(normal_nums) + 1
            else:
                next_num = 1

            while f'{year_prefix}{next_num:05d}' in existing_ids or User.query.get(f'{year_prefix}{next_num:05d}'):
                next_num += 1
            return f'{year_prefix}{next_num:05d}'

        return f'U{len(all_users) + 1:05d}'

    @staticmethod
    def generate_random_password(length=10):

        import secrets

        charset = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
        p = [
            secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ"),
            secrets.choice("abcdefghjkmnpqrstuvwxyz"),
            secrets.choice("23456789")
        ]
        p += [secrets.choice(charset) for _ in range(length - 3)]
        secrets.SystemRandom().shuffle(p)
        return "".join(p)

    @staticmethod
    def create_user(data, operator_name=None, operator_id=None, operator_role=None, skip_activity_log=False):
        name = data.get('name', '').strip()
        email = data.get('email', '').strip()
        password = data.get('password', '').strip()
        if not password or password.lower() in ('user123', 'default', 'none', 'nan') or password.startswith('='):
            password = UserService.generate_random_password(10)
        role = data.get('role', 'Student').strip()
        department = data.get('department', '').strip()

        if not name or not email:
            return None, "Full name and email address are required."

        email_ok, email_res = UserService.validate_tarumt_email(email)
        if not email_ok:
            return None, email_res
        email = email_res

        if not department:
            return None, "Department / Faculty is required."

        if role in ('Student', 'Staff'):
            course_val = str(data.get('course') or '').strip()
            if not course_val:
                return None, f"Course / Programme is required for {role} accounts."
            valid_course, course_res = UserService.validate_course_for_department(department, course_val)
            if not valid_course:
                return None, course_res
            course = course_res
        else:
            course = None

        year = None
        semester = None
        batch = None
        group = None
        if role == 'Student':
            ok_stu, stu_res = UserService.validate_and_format_student_fields(
                data.get('year'),
                data.get('semester'),
                data.get('batch'),
                data.get('group'),
                required=True
            )
            if not ok_stu:
                return None, stu_res
            year = stu_res['year']
            semester = stu_res['semester']
            batch = stu_res['batch']
            group = stu_res['group']

        existing_user = User.query.filter(db.func.lower(User.email) == email.lower()).first()
        if existing_user:
            return None, "A user with this email address already exists."

        user_id = UserService.generate_user_id(role, batch=batch)

        role_permissions_map = {
            'Super Admin': 'SUPERADMIN_ACCESS',
            'Admin': 'ADMIN_ACCESS',
            'Staff': 'STAFF_ACCESS',
            'Student': 'STUDENT_ACCESS'
        }
        permissions = data.get('permissions') or role_permissions_map.get(role, 'STUDENT_ACCESS')

        fb_uid, fb_err = FirebaseService.create_firebase_user(
            email=email,
            password=password,
            display_name=name
        )
        if fb_err:
            return None, fb_err

        final_uid = fb_uid or f'uid_{email.split("@")[0]}'

        existing_uid_user = User.query.filter_by(firebase_uid=final_uid).first()
        if existing_uid_user and existing_uid_user.user_id != user_id:
            return None, f"A user with this email or Firebase identity already exists (User ID: {existing_uid_user.user_id})."

        course = course if course else (str(data.get('course') or '').strip() or None)

        user = User(
            user_id=user_id,
            name=name,
            email=email,
            firebase_uid=final_uid,
            role=role,
            status='active',
            department=department,
            course=course,
            year=year,
            semester=semester,
            batch=batch,
            group=group,
            permissions=permissions
        )

        try:
            db.session.add(user)
            db.session.commit()
        except Exception as db_err:
            db.session.rollback()
            return None, f"Database error creating user account: {str(db_err)}"

        user_dict = user.to_dict()

        if not skip_activity_log:
            ActivityLogService.log_action(
                admin_name=operator_name or 'System Super Administrator',
                action_type='USER_CREATE',
                description=f"Created new user account for {name} ({email}) with Role '{role}'.",
                admin_role=operator_role or 'Super Admin',
                user_id=operator_id
            )

        user_sync_data = {
            'user_id': user.user_id,
            'id': user.user_id,
            'role_id': user.user_id,
            'firebase_uid': user.firebase_uid,
            'name': user.name,
            'email': user.email,
            'role': user.role,
            'status': user.status,
            'department': user.department,
            'course': user.course or '',
            'year': user.year,
            'semester': user.semester,
            'batch': user.batch or '',
            'group': user.group or '',
            'permissions': user.permissions or ''
        }
        FirebaseService.sync_status_update('users', user.user_id, user_sync_data)

        from services.email_service import EmailService
        email_ok, email_notice = EmailService.send_account_created_email(
            user_email=email,
            user_name=name,
            password=password,
            role=role
        )

        user_dict['email_notice'] = email_notice
        return user_dict, None

    @staticmethod
    def toggle_user_status(user_id, status, operator_name=None, operator_id=None, operator_role=None):
        if status not in ['active', 'deactivated']:
            return None, "Invalid status value. Must be 'active' or 'deactivated'."

        user = User.query.get(str(user_id))
        if not user:
            return None, "User not found."

        user.status = status
        user.updated_at = utc_now()
        db.session.commit()

        ActivityLogService.log_action(
            admin_name=operator_name or 'System Super Administrator',
            action_type='USER_STATUS_CHANGE',
            description=f"Changed user account status to '{status}' for {user.name} ({user.user_id}).",
            admin_role=operator_role or 'Super Admin',
            user_id=operator_id
        )

        user_sync_data = {
            'user_id': user.user_id,
            'firebase_uid': user.firebase_uid,
            'email': user.email,
            'name': user.name,
            'role': user.role,
            'status': user.status,
            'department': user.department
        }
        FirebaseService.sync_status_update('users', user.user_id, user_sync_data)

        return user.to_dict(), None

    @staticmethod
    def generate_import_template(file_format='xlsx'):

        import os
        import io

        static_file = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            'static', 'templates', 'tarumt_user_import_template.xlsx'
        )
        if not os.path.exists(static_file):
            try:
                import build_import_template
                build_import_template.create_template(static_file)
            except Exception:
                pass
        if os.path.exists(static_file):
            with open(static_file, 'rb') as f:
                return f.read()

        buf = io.BytesIO()
        build_import_template.create_template(buf)
        buf.seek(0)
        return buf.getvalue()

    @staticmethod
    def _read_xlsx_bytes_stdlib(file_bytes):
        """
        Parses an .xlsx file into a 2D list of rows using ONLY Python's standard library
        (zipfile + xml.etree.ElementTree). Zero external dependencies (no pandas/openpyxl needed).
        """
        import io
        import re
        import zipfile
        import xml.etree.ElementTree as ET

        def _col_letters_to_idx(col_str):
            idx = 0
            for ch in col_str:
                if 'A' <= ch <= 'Z':
                    idx = idx * 26 + (ord(ch) - ord('A') + 1)
            return idx - 1

        with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
            namelist = zf.namelist()

            # 1. Load sharedStrings.xml if present
            shared_strings = []
            if 'xl/sharedStrings.xml' in namelist:
                ss_root = ET.fromstring(zf.read('xl/sharedStrings.xml'))
                for elem in ss_root.iter():
                    if elem.tag.endswith('}si') or elem.tag == 'si':
                        texts = []
                        for sub in elem.iter():
                            if (sub.tag.endswith('}t') or sub.tag == 't') and sub.text:
                                texts.append(sub.text)
                        shared_strings.append(''.join(texts))

            # 2. Locate first worksheet (sheet1.xml)
            sheet_path = 'xl/worksheets/sheet1.xml'
            if sheet_path not in namelist:
                sheets = sorted(n for n in namelist if n.startswith('xl/worksheets/sheet') and n.endswith('.xml'))
                if not sheets:
                    raise ValueError("No worksheet found inside the .xlsx archive.")
                sheet_path = sheets[0]

            ws_root = ET.fromstring(zf.read(sheet_path))
            rows_matrix = []

            for row_elem in ws_root.iter():
                if not (row_elem.tag.endswith('}row') or row_elem.tag == 'row'):
                    continue
                row_cells = {}
                max_col = -1
                for c_elem in row_elem:
                    if not (c_elem.tag.endswith('}c') or c_elem.tag == 'c'):
                        continue
                    ref = c_elem.attrib.get('r', '')
                    m = re.match(r'^([A-Z]+)', ref)
                    col_idx = _col_letters_to_idx(m.group(1)) if m else (max_col + 1)
                    if col_idx > max_col:
                        max_col = col_idx

                    c_type = c_elem.attrib.get('t', '')
                    val = None
                    if c_type == 'inlineStr':
                        texts = []
                        for sub in c_elem.iter():
                            if (sub.tag.endswith('}t') or sub.tag == 't') and sub.text:
                                texts.append(sub.text)
                        val = ''.join(texts)
                    else:
                        v_text = None
                        for sub in c_elem:
                            if sub.tag.endswith('}v') or sub.tag == 'v':
                                v_text = sub.text
                                break
                        if v_text is not None:
                            if c_type == 's':
                                try:
                                    s_idx = int(v_text)
                                    val = shared_strings[s_idx] if 0 <= s_idx < len(shared_strings) else v_text
                                except Exception:
                                    val = v_text
                            else:
                                val = v_text
                    row_cells[col_idx] = val

                if max_col >= 0:
                    rows_matrix.append([row_cells.get(i, None) for i in range(max_col + 1)])
                else:
                    rows_matrix.append([])

            return rows_matrix

    @staticmethod
    def batch_import_users(file_storage, operator_name=None, operator_id=None, operator_role=None):

        import io
        import os
        import csv

        filename = getattr(file_storage, 'filename', '') or ''
        ext = os.path.splitext(filename)[1].lower()

        if ext not in ['.xlsx', '.xls', '.csv']:
            return None, "Unsupported file format. Please upload an Excel (.xlsx, .xls) or CSV (.csv) file."

        file_bytes = file_storage.read()
        if not file_bytes:
            return None, "The uploaded file is empty. Please select a valid file."

        def _is_empty_cell(val):
            if val is None:
                return True
            s = str(val).strip()
            return s == '' or s.lower() in ('nan', 'none')

        rows_matrix = []
        try:
            if ext == '.csv':
                try:
                    text = file_bytes.decode('utf-8-sig')
                except Exception:
                    text = file_bytes.decode('latin-1')
                reader = csv.reader(io.StringIO(text))
                rows_matrix = [list(r) for r in reader]
            else:
                rows_matrix = UserService._read_xlsx_bytes_stdlib(file_bytes)
        except Exception as e:
            return None, f"Failed to read spreadsheet file: {str(e)}"

        if not rows_matrix:
            return None, "The spreadsheet contains no data rows."

        header_row_idx = None
        for idx, row in enumerate(rows_matrix):
            cells = [str(val).strip().lower() for val in row if not _is_empty_cell(val)]
            if len(cells) >= 3 and any('name' in c for c in cells) and any('email' in c for c in cells):
                header_row_idx = idx
                break

        if header_row_idx is None:
            header_row_idx = 0

        headers = [str(x).strip() if x is not None else '' for x in rows_matrix[header_row_idx]]
        data_rows = rows_matrix[header_row_idx + 1:]

        col_idx_map = {}
        for c_i, col in enumerate(headers):
            clean = str(col).strip().lower().replace('_', ' ').replace('-', ' ')
            if not clean:
                continue
            if 'name' in clean and 'name' not in col_idx_map:
                col_idx_map['name'] = c_i
            elif ('email' in clean or 'mail' in clean) and 'email' not in col_idx_map:
                col_idx_map['email'] = c_i
            elif 'role' in clean and 'role' not in col_idx_map:
                col_idx_map['role'] = c_i
            elif ('dept' in clean or 'faculty' in clean or 'department' in clean) and 'department' not in col_idx_map:
                col_idx_map['department'] = c_i
            elif ('course' in clean or 'programme' in clean or 'program' in clean) and 'course' not in col_idx_map:
                col_idx_map['course'] = c_i
            elif 'year' in clean and 'year' not in col_idx_map:
                col_idx_map['year'] = c_i
            elif 'sem' in clean and 'semester' not in col_idx_map:
                col_idx_map['semester'] = c_i
            elif ('batch' in clean or 'intake' in clean) and 'batch' not in col_idx_map:
                col_idx_map['batch'] = c_i
            elif ('group' in clean or 'tutorial' in clean) and 'group' not in col_idx_map:
                col_idx_map['group'] = c_i
            elif 'pass' in clean and 'password' not in col_idx_map:
                col_idx_map['password'] = c_i

        if 'name' not in col_idx_map or 'email' not in col_idx_map:
            return None, "Required columns missing. Please use the downloaded template containing 'Full Name', 'Email Address', 'Role', and 'Department / Faculty' headers in Row 8."

        def _get_cell(row_vals, key):
            c_i = col_idx_map.get(key)
            if c_i is None or c_i >= len(row_vals):
                return None
            val = row_vals[c_i]
            return None if _is_empty_cell(val) else val

        success_count = 0
        failed_count = 0
        errors = []
        created_users = []

        valid_roles = {
            'student': 'Student',
            'staff': 'Staff',
            'admin': 'Admin',
            'administrator': 'Admin',
            'super admin': 'Super Admin',
            'super administrator': 'Super Admin'
        }

        seen_emails_in_file = set()

        for offset, row in enumerate(data_rows):
            row_num = header_row_idx + offset + 2
            name_raw = _get_cell(row, 'name')
            email_raw = _get_cell(row, 'email')

            name_val = str(name_raw or '').strip()
            email_val = str(email_raw or '').strip()

            if not name_val and not email_val:
                continue

            if not name_val:
                failed_count += 1
                errors.append(f"Row {row_num}: Full Name is required.")
                continue

            email_ok, email_res = UserService.validate_tarumt_email(email_val)
            if not email_ok:
                failed_count += 1
                errors.append(f"Row {row_num} ({name_val}): {email_res}")
                continue
            email_val = email_res

            email_lower = email_val.lower()
            if email_lower in seen_emails_in_file:
                failed_count += 1
                errors.append(f"Row {row_num} ({email_val}): Duplicate email address found in uploaded file.")
                continue
            seen_emails_in_file.add(email_lower)

            r_val = _get_cell(row, 'role')
            raw_role = str(r_val or '').strip()
            if raw_role and raw_role.lower() not in valid_roles:
                failed_count += 1
                errors.append(f"Row {row_num} ({email_val}): Invalid role '{raw_role}'. Must be Student, Staff, Admin, or Super Admin.")
                continue
            role = valid_roles.get(raw_role.lower(), 'Student')

            d_val = _get_cell(row, 'department')
            dept_val = str(d_val or '').strip()
            if not dept_val:
                failed_count += 1
                errors.append(f"Row {row_num} ({email_val}): Department / Faculty is mandatory for all accounts.")
                continue

            course_val = ''
            c_val = _get_cell(row, 'course')
            if c_val is not None:
                c_str = str(c_val).strip()
                if ' - ' in c_str:
                    course_val = c_str.split(' - ')[0].strip()
                elif ' — ' in c_str:
                    course_val = c_str.split(' — ')[0].strip()
                else:
                    course_val = c_str

            # Role-specific validation rules
            # 1. Staff and Student must have department and course
            if role in ('Student', 'Staff'):
                if not course_val:
                    failed_count += 1
                    errors.append(f"Row {row_num} ({email_val}): Course / Programme is mandatory for {role} accounts.")
                    continue
                valid_course, course_res = UserService.validate_course_for_department(dept_val, course_val)
                if not valid_course:
                    failed_count += 1
                    errors.append(f"Row {row_num} ({email_val}): {course_res}")
                    continue
                course_val = course_res

            # 2. Student additionally requires year, semester, batch, group
            year_val = None
            sem_val = None
            batch_val = None
            group_val = None

            if role == 'Student':
                y_raw = _get_cell(row, 'year')
                s_raw = _get_cell(row, 'semester')
                b_raw = _get_cell(row, 'batch')
                g_raw = _get_cell(row, 'group')

                ok_stu, stu_res = UserService.validate_and_format_student_fields(
                    y_raw,
                    s_raw,
                    b_raw,
                    g_raw,
                    required=True
                )
                if not ok_stu:
                    failed_count += 1
                    errors.append(f"Row {row_num} ({email_val}): {stu_res}")
                    continue

                year_val = stu_res['year']
                sem_val = stu_res['semester']
                batch_val = stu_res['batch']
                group_val = stu_res['group']

            # 3. Admin / Super Admin only requires department; others can be left blank
            if role in ('Admin', 'Super Admin'):
                course_val = None
                year_val = None
                sem_val = None
                batch_val = None
                group_val = None

            custom_pwd = ''
            p_val = _get_cell(row, 'password')
            if p_val is not None:
                p_str = str(p_val).strip()
                if p_str and p_str.lower() not in ('nan', 'none', 'default', 'user123') and not p_str.startswith('='):
                    if len(p_str) < 6:
                        failed_count += 1
                        errors.append(f"Row {row_num} ({email_val}): Password must be at least 6 characters (or leave blank to auto-generate).")
                        continue
                    custom_pwd = p_str

            pwd_val = custom_pwd if custom_pwd else UserService.generate_random_password(10)

            user_payload = {
                'name': name_val,
                'email': email_val,
                'role': role,
                'department': dept_val,
                'password': pwd_val,
                'course': course_val or None,
                'year': year_val,
                'semester': sem_val,
                'batch': batch_val or None,
                'group': group_val or None
            }

            try:
                user_dict, err = UserService.create_user(
                    user_payload,
                    operator_name=operator_name,
                    operator_id=operator_id,
                    operator_role=operator_role,
                    skip_activity_log=True
                )
                if err:
                    failed_count += 1
                    errors.append(f"Row {row_num} ({email_val}): {err}")
                else:
                    success_count += 1
                    created_users.append(user_dict)
            except Exception as row_err:
                db.session.rollback()
                failed_count += 1
                errors.append(f"Row {row_num} ({email_val}): Unexpected error: {str(row_err)}")

        total_processed = success_count + failed_count
        if total_processed == 0:
            return None, "No user records found to import. Please ensure data is filled below the header row."

        import_log_id = None
        if success_count > 0:
            log_entry = ActivityLogService.log_action(
                admin_name=operator_name or 'System Super Administrator',
                action_type='USER_IMPORT',
                description=f"Imported {success_count} user account(s) via batch file upload.",
                admin_role=operator_role or 'Super Admin',
                user_id=operator_id
            )
            if isinstance(log_entry, dict):
                import_log_id = log_entry.get('log_id') or log_entry.get('id')

        summary = {
            'total': total_processed,
            'imported': success_count,
            'failed': failed_count,
            'errors': errors,
            'created_users': created_users,
            'log_id': import_log_id,
            'message': f"Batch import completed: {success_count} user(s) successfully created, {failed_count} skipped/failed."
        }
        return summary, None
