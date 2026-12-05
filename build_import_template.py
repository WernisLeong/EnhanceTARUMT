import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.workbook.defined_name import DefinedName
import os

# Department to Course mapping
FACULTY_COURSES = {
    "FOCS": [
        "DFT - Diploma in Information Technology",
        "DCS - Diploma in Computer Science",
        "DIS - Diploma in Information Systems",
        "RSD - Bachelor of Information Technology (Honours) in Software Systems Development",
        "RDS - Bachelor of Computer Science (Honours) in Data Science",
        "RIS - Bachelor of Information Technology (Honours) in Information Security",
        "RST - Bachelor of Computer Science (Honours) in Interactive Software Technology",
        "REI - Bachelor of Information Systems (Honours) in Enterprise Information Systems",
        "RMM - Bachelor of Science (Honours) in Management Mathematics with Computing",
        "FOCS - Faculty of Computing and Information Technology (General)"
    ],
    "FOAS": [
        "DFD - Diploma in Food Science",
        "DAC - Diploma in Aquaculture",
        "DSP - Diploma in Sport and Exercise Science",
        "RBS - Bachelor of Science (Honours) in Bioscience with Chemistry",
        "RFD - Bachelor of Science (Honours) in Food Science",
        "RAN - Bachelor of Science (Honours) in Analytical Chemistry",
        "RNT - Bachelor of Science (Honours) in Nutrition",
        "RSE - Bachelor of Science (Honours) in Sports and Exercise Science",
        "FOAS - Faculty of Applied Sciences (General)"
    ],
    "FOBE": [
        "DQS - Diploma in Quantity Surveying",
        "DRE - Diploma in Real Estate Management",
        "DAR - Diploma in Architecture",
        "DCM - Diploma in Building / Construction Management",
        "RQS - Bachelor of Quantity Surveying (Honours)",
        "RRE - Bachelor of Real Estate Management (Honours)",
        "RCM - Bachelor of Construction Management and Economics (Honours)",
        "RIA - Bachelor of Interior Architecture (Honours)",
        "RAR - Bachelor of Science in Architecture (Honours)",
        "FOBE - Faculty of Built Environment (General)"
    ],
    "FCCI": [
        "DMC - Diploma in Mass Communication",
        "DGD - Diploma in Graphic Design",
        "DMD - Diploma in Multimedia Design",
        "DFN - Diploma in Fashion Design",
        "RBC - Bachelor of Communication (Honours) in Broadcasting",
        "RJN - Bachelor of Communication (Honours) in Journalism",
        "RPR - Bachelor of Communication (Honours) in Public Relations",
        "RAD - Bachelor of Communication (Honours) in Advertising",
        "RGD - Bachelor of Design (Honours) in Graphic Design",
        "RMD - Bachelor of Creative Multimedia (Honours)",
        "FCCI - Faculty of Communication and Creative Industries (General)"
    ],
    "FSSH": [
        "DCO - Diploma in Counselling",
        "DEH - Diploma in Hotel Management",
        "DET - Diploma in Tourism Management",
        "DEC - Diploma in Early Childhood Education",
        "RPY - Bachelor of Social Science (Honours) in Psychology",
        "RED - Bachelor of Arts (Honours) in English with Drama",
        "REE - Bachelor of Arts (Honours) in English with Education",
        "RHM - Bachelor of Hospitality Management (Honours)",
        "RTM - Bachelor of Tourism Management (Honours)",
        "REC - Bachelor of Early Childhood Education (Honours)",
        "FSSH - Faculty of Social Science and Humanities (General)"
    ],
    "CPUS": [
        "FSP - Foundation in Science",
        "FAP - Foundation in Arts",
        "FBP - Foundation in Business",
        "FCP - Foundation in Computing",
        "CPUS - Centre for Pre-University Studies (General)"
    ]
}

DEPARTMENTS = [
    # 6 Academic Faculties & Centres
    ("Faculty of Computing and Information Technology (FOCS)", "COURSES_FOCS"),
    ("Faculty of Applied Sciences (FOAS)", "COURSES_FOAS"),
    ("Faculty of Built Environment (FOBE)", "COURSES_FOBE"),
    ("Faculty of Communication and Creative Industries (FCCI)", "COURSES_FCCI"),
    ("Faculty of Social Science and Humanities (FSSH)", "COURSES_FSSH"),
    ("Centre for Pre-University Studies (CPUS)", "COURSES_CPUS"),
    # 7 Administrative & Operational Departments
    ("Department of Student Affairs (DSA)", "COURSES_EMPTY"),
    ("Department of Information Technology (ITD)", "COURSES_EMPTY"),
    ("Department of Examinations and Credit Accumulation (DECA)", "COURSES_EMPTY"),
    ("Department of Registrar", "COURSES_EMPTY"),
    ("Department of Bursary", "COURSES_EMPTY"),
    ("Library Services", "COURSES_EMPTY"),
    ("President's Office", "COURSES_EMPTY")
]

def create_template(filepath):
    wb = openpyxl.Workbook()

    # Sheet 1: User Import (Visible)
    ws = wb.active
    ws.title = "User Import"
    ws.views.sheetView[0].showGridLines = True

    # Sheet 2: Instructions & Rules (Visible)
    ws_guide = wb.create_sheet(title="Instructions & Rules")
    ws_guide.views.sheetView[0].showGridLines = True

    # Sheet 3: Lookup Data (Hidden) - for Dependent Dropdowns
    ws_lookup = wb.create_sheet(title="Lookup Data")
    ws_lookup.views.sheetView[0].showGridLines = True
    ws_lookup.sheet_state = "hidden"

    # Styling constants
    c_navy = "1B365D"
    c_blue = "2563EB"
    c_border = "CBD5E1"
    c_warn_bg = "FEF3C7"
    c_warn_border = "F59E0B"
    c_warn_text = "92400E"
    c_instruct_bg = "F8FAFC"
    c_row_alt1 = "FFFFFF"
    c_row_alt2 = "F8FAFC"

    thin_border = Border(
        left=Side(style='thin', color=c_border),
        right=Side(style='thin', color=c_border),
        top=Side(style='thin', color=c_border),
        bottom=Side(style='thin', color=c_border)
    )
    warn_border = Border(
        left=Side(style='thin', color=c_warn_border),
        right=Side(style='thin', color=c_warn_border),
        top=Side(style='thin', color=c_warn_border),
        bottom=Side(style='thin', color=c_warn_border)
    )

    left_align = Alignment(horizontal="left", vertical="center")
    center_align = Alignment(horizontal="center", vertical="center")
    unlocked_protection = Protection(locked=False)

    # ─────────────────────────────────────────────────────────────
    # Populate Sheet 3: Lookup Data & Define Named Ranges
    # ─────────────────────────────────────────────────────────────
    ws_lookup.cell(row=1, column=1, value="Department").font = Font(name="Segoe UI", size=9, bold=True)
    ws_lookup.cell(row=1, column=2, value="RangeName").font = Font(name="Segoe UI", size=9, bold=True)

    for idx, (dept_name, range_name) in enumerate(DEPARTMENTS, 2):
        ws_lookup.cell(row=idx, column=1, value=dept_name)
        ws_lookup.cell(row=idx, column=2, value=range_name)

    # Named Range for VLOOKUP table: DeptLookup
    wb.defined_names.add(DefinedName("DeptLookup", attr_text=f"'Lookup Data'!$A$2:$B${len(DEPARTMENTS)+1}"))

    # Populate course lists in columns C to H
    col_map_fac = {
        "FOCS": (3, "COURSES_FOCS"),
        "FOAS": (4, "COURSES_FOAS"),
        "FOBE": (5, "COURSES_FOBE"),
        "FCCI": (6, "COURSES_FCCI"),
        "FSSH": (7, "COURSES_FSSH"),
        "CPUS": (8, "COURSES_CPUS")
    }

    for fac_code, (col_num, r_name) in col_map_fac.items():
        c_list = FACULTY_COURSES[fac_code]
        ws_lookup.cell(row=1, column=col_num, value=fac_code).font = Font(name="Segoe UI", size=9, bold=True)
        for c_idx, course_str in enumerate(c_list, 2):
            ws_lookup.cell(row=c_idx, column=col_num, value=course_str)
        col_letter = get_column_letter(col_num)
        wb.defined_names.add(DefinedName(r_name, attr_text=f"'Lookup Data'!${col_letter}$2:${col_letter}${len(c_list)+1}"))

    # Empty list for Administrative Departments (Column I, cell I2 is blank)
    ws_lookup.cell(row=1, column=9, value="EMPTY").font = Font(name="Segoe UI", size=9, bold=True)
    ws_lookup.cell(row=2, column=9, value="")
    wb.defined_names.add(DefinedName("COURSES_EMPTY", attr_text="'Lookup Data'!$I$2:$I$2"))

    # ─────────────────────────────────────────────────────────────
    # Populate Sheet 2: Reference Columns (K to O) in Instructions & Rules
    # ─────────────────────────────────────────────────────────────
    roles = ["Student", "Staff", "Admin", "Super Admin"]
    for idx, r in enumerate(roles, 2):
        ws_guide.cell(row=idx, column=11, value=r)

    dept_names = [d[0] for d in DEPARTMENTS]
    for idx, d in enumerate(dept_names, 2):
        ws_guide.cell(row=idx, column=12, value=d)

    years = [1, 2, 3, 4, 5]
    for idx, y in enumerate(years, 2):
        ws_guide.cell(row=idx, column=14, value=y)

    semesters = [1, 2, 3]
    for idx, s in enumerate(semesters, 2):
        ws_guide.cell(row=idx, column=15, value=s)

    ref_headers = ["Role List", "Department List", "Course List (All)", "Year List", "Semester List"]
    for i, rh in enumerate(ref_headers, 11):
        cell = ws_guide.cell(row=1, column=i, value=rh)
        cell.font = Font(name="Segoe UI", size=9, bold=True, color="64748B")

    # Defined Names for static dropdowns
    wb.defined_names.add(DefinedName("RoleList", attr_text=f"'Instructions & Rules'!$K$2:$K${len(roles)+1}"))
    wb.defined_names.add(DefinedName("DepartmentList", attr_text=f"'Instructions & Rules'!$L$2:$L${len(dept_names)+1}"))
    wb.defined_names.add(DefinedName("YearList", attr_text=f"'Instructions & Rules'!$N$2:$N${len(years)+1}"))
    wb.defined_names.add(DefinedName("SemesterList", attr_text=f"'Instructions & Rules'!$O$2:$O${len(semesters)+1}"))

    # ─────────────────────────────────────────────────────────────
    # Build Sheet 1: User Import
    # ─────────────────────────────────────────────────────────────
    ws.merge_cells("A1:J1")
    t_cell = ws["A1"]
    t_cell.value = "TAR UMT Portal — Batch User Import Template"
    t_cell.font = Font(name="Segoe UI", size=13, bold=True, color="FFFFFF")
    t_cell.fill = PatternFill(start_color=c_navy, end_color=c_navy, fill_type="solid")
    t_cell.alignment = center_align
    ws.row_dimensions[1].height = 36

    ws.merge_cells("A2:J2")
    i_header = ws["A2"]
    i_header.value = "IMPORTANT INSTRUCTIONS & REQUIREMENTS (Please click 'Enable Editing' in Excel if prompted)"
    i_header.font = Font(name="Segoe UI", size=9.5, bold=True, color=c_warn_text)
    i_header.fill = PatternFill(start_color=c_warn_bg, end_color=c_warn_bg, fill_type="solid")
    i_header.alignment = left_align
    i_header.border = warn_border
    ws.row_dimensions[2].height = 24

    instructions = [
        "1. MANDATORY FIELDS: Full Name, Email Address, Role, and Department / Faculty are strictly required for all accounts.",
        "2. ROLE REQUIREMENTS: Student and Academic Staff require Course / Programme. Students additionally require Study Year, Semester, Intake Batch, and Tutorial Group.",
        "3. DEPENDENT COURSE DROPDOWN: Select Department in Col D first; the Course dropdown in Col E will automatically display only courses for that Department.",
        "4. RANDOM PASSWORD: Leave Column J blank. System automatically generates a secure random password and emails it to each user.",
        "5. DO NOT ALTER HEADERS: Never delete, rename, hide, or rearrange column headers in Row 8."
    ]

    for idx, inst in enumerate(instructions, 3):
        ws.merge_cells(f"A{idx}:J{idx}")
        cell = ws[f"A{idx}"]
        cell.value = inst
        cell.font = Font(name="Segoe UI", size=9, bold=True, color="334155")
        cell.fill = PatternFill(start_color=c_instruct_bg, end_color=c_instruct_bg, fill_type="solid")
        cell.alignment = left_align
        cell.border = thin_border
        ws.row_dimensions[idx].height = 20

    headers = [
        "Full Name",
        "Email Address",
        "Role",
        "Department / Faculty",
        "Course / Programme",
        "Study Year",
        "Semester",
        "Intake Batch",
        "Tutorial Group",
        "Password (Optional - Auto-Generated if Blank)"
    ]

    header_font = Font(name="Segoe UI", size=10, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color=c_blue, end_color=c_blue, fill_type="solid")

    for col_idx, h in enumerate(headers, 1):
        cell = ws.cell(row=8, column=col_idx, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center_align
        cell.border = thin_border
    ws.row_dimensions[8].height = 32

    total_rows = 150
    start_row = 9
    end_row = start_row + total_rows - 1

    cell_font = Font(name="Segoe UI", size=10, color="0F172A")
    fill_alt1 = PatternFill(start_color=c_row_alt1, end_color=c_row_alt1, fill_type="solid")
    fill_alt2 = PatternFill(start_color=c_row_alt2, end_color=c_row_alt2, fill_type="solid")

    for r in range(start_row, end_row + 1):
        row_fill = fill_alt1 if (r % 2 == 1) else fill_alt2
        ws.row_dimensions[r].height = 21
        for c_idx in range(1, 11):
            cell = ws.cell(row=r, column=c_idx)
            cell.font = cell_font
            cell.fill = row_fill
            cell.border = thin_border
            cell.alignment = center_align if c_idx in [3, 6, 7] else left_align
            cell.protection = unlocked_protection

        # Hidden helper formula in Column K: maps Department in Col D to Named Range
        ws.cell(row=r, column=11, value=f'=IFERROR(VLOOKUP(D{r},DeptLookup,2,FALSE),"COURSES_EMPTY")')

    # Hide helper Column K on Sheet 1
    ws.column_dimensions['K'].hidden = True

    # ─────────────────────────────────────────────────────────────
    # Data Validations on Sheet 1
    # ─────────────────────────────────────────────────────────────

    # 1. Role Dropdown (Column C)
    dv_role = DataValidation(
        type="list",
        formula1=f"='Instructions & Rules'!$K$2:$K${len(roles)+1}",
        allow_blank=True
    )
    dv_role.showDropDown = False
    dv_role.showErrorMessage = True
    dv_role.showInputMessage = True
    dv_role.errorTitle = "Invalid Role"
    dv_role.error = "Please select a valid role from the dropdown: Student, Staff, Admin, or Super Admin."
    dv_role.promptTitle = "Role Selection"
    dv_role.prompt = "Select Account Role from dropdown."
    ws.add_data_validation(dv_role)
    dv_role.add(f"C{start_row}:C{end_row}")

    # 2. Department Dropdown (Column D)
    dv_dept = DataValidation(
        type="list",
        formula1=f"='Instructions & Rules'!$L$2:$L${len(dept_names)+1}",
        allow_blank=True
    )
    dv_dept.showDropDown = False
    dv_dept.showErrorMessage = True
    dv_dept.showInputMessage = True
    dv_dept.errorTitle = "Invalid Department"
    dv_dept.error = "Please select an official Department / Faculty from the dropdown list."
    dv_dept.promptTitle = "Department Selection"
    dv_dept.prompt = "Select Department / Faculty from dropdown."
    ws.add_data_validation(dv_dept)
    dv_dept.add(f"D{start_row}:D{end_row}")

    # 3. Dependent Course Dropdown (Column E)
    # References hidden helper cell $K9 which dynamically resolves to the faculty's course list
    dv_course = DataValidation(
        type="list",
        formula1="=INDIRECT($K9)",
        allow_blank=True
    )
    dv_course.showDropDown = False
    dv_course.showErrorMessage = False  # Allows blank gracefully for Admin / non-academic depts
    dv_course.showInputMessage = True
    dv_course.promptTitle = "Course / Programme"
    dv_course.prompt = "Select Course based on chosen Department in Column D."
    ws.add_data_validation(dv_course)
    dv_course.add(f"E{start_row}:E{end_row}")

    # 4. Study Year Dropdown (Column F)
    dv_year = DataValidation(
        type="list",
        formula1=f"='Instructions & Rules'!$N$2:$N${len(years)+1}",
        allow_blank=True
    )
    dv_year.showDropDown = False
    dv_year.showErrorMessage = True
    dv_year.showInputMessage = True
    dv_year.errorTitle = "Invalid Year"
    dv_year.error = "Study Year must be an integer between 1 and 5."
    dv_year.promptTitle = "Study Year"
    dv_year.prompt = "Select Study Year (1 to 5) for Student accounts."
    ws.add_data_validation(dv_year)
    dv_year.add(f"F{start_row}:F{end_row}")

    # 5. Semester Dropdown (Column G)
    dv_sem = DataValidation(
        type="list",
        formula1=f"='Instructions & Rules'!$O$2:$O${len(semesters)+1}",
        allow_blank=True
    )
    dv_sem.showDropDown = False
    dv_sem.showErrorMessage = True
    dv_sem.showInputMessage = True
    dv_sem.errorTitle = "Invalid Semester"
    dv_sem.error = "Semester must be an integer between 1 and 3."
    dv_sem.promptTitle = "Semester"
    dv_sem.prompt = "Select Semester (1 to 3) for Student accounts."
    ws.add_data_validation(dv_sem)
    dv_sem.add(f"G{start_row}:G{end_row}")

    # 6. Intake Batch (Column H) — 6-digit number
    dv_batch = DataValidation(
        type="whole",
        operator="between",
        formula1="100000",
        formula2="999999",
        allow_blank=True
    )
    dv_batch.showErrorMessage = True
    dv_batch.showInputMessage = True
    dv_batch.errorTitle = "Invalid Intake Batch"
    dv_batch.error = "Intake Batch must be a 6-digit number (e.g. 202506)."
    dv_batch.promptTitle = "Intake Batch (6 Digits)"
    dv_batch.prompt = "Enter 6-digit Intake Batch number (e.g. 202506)."
    ws.add_data_validation(dv_batch)
    dv_batch.add(f"H{start_row}:H{end_row}")

    # 7. Tutorial Group (Column I) — positive number only
    dv_group = DataValidation(
        type="whole",
        operator="greaterThanOrEqual",
        formula1="1",
        allow_blank=True
    )
    dv_group.showErrorMessage = True
    dv_group.showInputMessage = True
    dv_group.errorTitle = "Invalid Tutorial Group"
    dv_group.error = "Please enter the Tutorial Group number only (e.g. 1, 2, 3)."
    dv_group.promptTitle = "Tutorial Group (Number Only)"
    dv_group.prompt = "Enter group number only (e.g. 1, 2, 3)."
    ws.add_data_validation(dv_group)
    dv_group.add(f"I{start_row}:I{end_row}")

    # Column widths for Sheet 1
    col_widths = {
        1: 26,  # Full Name
        2: 34,  # Email Address
        3: 18,  # Role
        4: 52,  # Department / Faculty
        5: 56,  # Course / Programme
        6: 14,  # Study Year
        7: 14,  # Semester
        8: 18,  # Intake Batch
        9: 18,  # Tutorial Group
        10: 48  # Password
    }
    for col_idx, width in col_widths.items():
        ws.column_dimensions[get_column_letter(col_idx)].width = width

    # ─────────────────────────────────────────────────────────────
    # Build Sheet 2: Instructions & Rules
    # ─────────────────────────────────────────────────────────────
    ws_guide.merge_cells("A1:D1")
    g_title = ws_guide["A1"]
    g_title.value = "TAR UMT Batch User Import — Guidelines & Validation Rules"
    g_title.font = Font(name="Segoe UI", size=13, bold=True, color="FFFFFF")
    g_title.fill = PatternFill(start_color=c_navy, end_color=c_navy, fill_type="solid")
    g_title.alignment = center_align
    ws_guide.row_dimensions[1].height = 36

    field_headers = ["Field Name", "Requirement", "Allowed Values / Format", "Validation Rule"]
    for c_idx, h in enumerate(field_headers, 1):
        cell = ws_guide.cell(row=4, column=c_idx, value=h)
        cell.font = Font(name="Segoe UI", size=10, bold=True, color="FFFFFF")
        cell.fill = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
        cell.alignment = center_align
        cell.border = thin_border
    ws_guide.row_dimensions[4].height = 26

    field_rules = [
        ("Full Name", "REQUIRED", "Text (Plain English / Pinyin)", "Must not be empty or blank."),
        ("Email Address", "REQUIRED", "Valid email (@student.tarc.edu.my or @tarc.edu.my)", "Only @tarc.edu.my or @student.tarc.edu.my allowed. Must be globally unique."),
        ("Role", "REQUIRED", "Select from dropdown menu", "Select from dropdown in Column C: Student, Staff, Admin, or Super Admin."),
        ("Department / Faculty", "REQUIRED", "Select from dropdown menu", "Select from dropdown in Column D. Mandatory for all roles."),
        ("Course / Programme", "REQUIRED (Student & Staff)", "Dependent dropdown based on Department", "Filtered by Column D. Mandatory for Student and Staff; leave blank for Admin and administrative depts."),
        ("Study Year", "REQUIRED (Student)", "Integer (1 - 5)", "Select from dropdown in Column F (1 - 5). Mandatory for Student accounts; leave blank for Staff and Admin."),
        ("Semester", "REQUIRED (Student)", "Integer (1 - 3)", "Select from dropdown in Column G (1 - 3). Mandatory for Student accounts; leave blank for Staff and Admin."),
        ("Intake Batch", "REQUIRED (Student)", "6-digit number (e.g. 202506)", "Must be exactly 6 digits (YYYYMM). Mandatory for Student accounts; leave blank for Staff and Admin."),
        ("Tutorial Group", "REQUIRED (Student)", "Group number only (e.g. 1, 2, 3)", "Enter positive number only (e.g. 1, 2, 3). Mandatory for Student accounts; leave blank for Staff and Admin."),
        ("Password", "OPTIONAL", "Minimum 6 characters", "Leave blank. System automatically generates a secure random password and emails it to the user.")
    ]

    for r_idx, r_data in enumerate(field_rules, 5):
        for c_idx, val in enumerate(r_data, 1):
            cell = ws_guide.cell(row=r_idx, column=c_idx, value=val)
            is_req = "REQUIRED" in val
            cell.font = Font(name="Segoe UI", size=9.5, bold=(c_idx == 2 and is_req))
            cell.border = thin_border
            cell.alignment = center_align if c_idx == 2 else left_align
        ws_guide.row_dimensions[r_idx].height = 24

    ws_guide.column_dimensions["A"].width = 26
    ws_guide.column_dimensions["B"].width = 30
    ws_guide.column_dimensions["C"].width = 54
    ws_guide.column_dimensions["D"].width = 96

    # Hide the reference data columns in ws_guide
    for col_letter in ["K", "L", "M", "N", "O"]:
        ws_guide.column_dimensions[col_letter].hidden = True

    if isinstance(filepath, str):
        os.makedirs(os.path.dirname(filepath), exist_ok=True)
    wb.save(filepath)
    if isinstance(filepath, str):
        print(f"Generated Excel template at: {filepath}")

if __name__ == '__main__':
    target = os.path.join(os.path.dirname(__file__), 'static', 'templates', 'tarumt_user_import_template.xlsx')
    create_template(target)
