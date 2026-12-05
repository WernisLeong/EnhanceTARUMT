const DEPARTMENT_COURSES = {
    "FOCS": [
        { code: "DFT", name: "DFT - Diploma in Information Technology" },
        { code: "DCS", name: "DCS - Diploma in Computer Science" },
        { code: "DIS", name: "DIS - Diploma in Information Systems" },
        { code: "RSD", name: "RSD - Bachelor of Information Technology (Honours) in Software Systems Development" },
        { code: "RDS", name: "RDS - Bachelor of Computer Science (Honours) in Data Science" },
        { code: "RIS", name: "RIS - Bachelor of Information Technology (Honours) in Information Security" },
        { code: "RST", name: "RST - Bachelor of Computer Science (Honours) in Interactive Software Technology" },
        { code: "REI", name: "REI - Bachelor of Information Systems (Honours) in Enterprise Information Systems" },
        { code: "RMM", name: "RMM - Bachelor of Science (Honours) in Management Mathematics with Computing" },
        { code: "FOCS", name: "FOCS - Faculty of Computing and Information Technology (General)" }
    ],
    "FOAS": [
        { code: "DFD", name: "DFD - Diploma in Food Science" },
        { code: "DAC", name: "DAC - Diploma in Aquaculture" },
        { code: "DSP", name: "DSP - Diploma in Sport and Exercise Science" },
        { code: "RBS", name: "RBS - Bachelor of Science (Honours) in Bioscience with Chemistry" },
        { code: "RFD", name: "RFD - Bachelor of Science (Honours) in Food Science" },
        { code: "RAN", name: "RAN - Bachelor of Science (Honours) in Analytical Chemistry" },
        { code: "RNT", name: "RNT - Bachelor of Science (Honours) in Nutrition" },
        { code: "RSE", name: "RSE - Bachelor of Science (Honours) in Sports and Exercise Science" },
        { code: "FOAS", name: "FOAS - Faculty of Applied Sciences (General)" }
    ],
    "FOBE": [
        { code: "DQS", name: "DQS - Diploma in Quantity Surveying" },
        { code: "DRE", name: "DRE - Diploma in Real Estate Management" },
        { code: "DAR", name: "DAR - Diploma in Architecture" },
        { code: "DCM", name: "DCM - Diploma in Building / Construction Management" },
        { code: "RQS", name: "RQS - Bachelor of Quantity Surveying (Honours)" },
        { code: "RRE", name: "RRE - Bachelor of Real Estate Management (Honours)" },
        { code: "RCM", name: "RCM - Bachelor of Construction Management and Economics (Honours)" },
        { code: "RIA", name: "RIA - Bachelor of Interior Architecture (Honours)" },
        { code: "RAR", name: "RAR - Bachelor of Science in Architecture (Honours)" },
        { code: "FOBE", name: "FOBE - Faculty of Built Environment (General)" }
    ],
    "FCCI": [
        { code: "DMC", name: "DMC - Diploma in Mass Communication" },
        { code: "DGD", name: "DGD - Diploma in Graphic Design" },
        { code: "DMD", name: "DMD - Diploma in Multimedia Design" },
        { code: "DFN", name: "DFN - Diploma in Fashion Design" },
        { code: "RBC", name: "RBC - Bachelor of Communication (Honours) in Broadcasting" },
        { code: "RJN", name: "RJN - Bachelor of Communication (Honours) in Journalism" },
        { code: "RPR", name: "RPR - Bachelor of Communication (Honours) in Public Relations" },
        { code: "RAD", name: "RAD - Bachelor of Communication (Honours) in Advertising" },
        { code: "RGD", name: "RGD - Bachelor of Design (Honours) in Graphic Design" },
        { code: "RMD", name: "RMD - Bachelor of Creative Multimedia (Honours)" },
        { code: "FCCI", name: "FCCI - Faculty of Communication and Creative Industries (General)" }
    ],
    "FSSH": [
        { code: "DCO", name: "DCO - Diploma in Counselling" },
        { code: "DEH", name: "DEH - Diploma in Hotel Management" },
        { code: "DET", name: "DET - Diploma in Tourism Management" },
        { code: "DEC", name: "DEC - Diploma in Early Childhood Education" },
        { code: "RPY", name: "RPY - Bachelor of Social Science (Honours) in Psychology" },
        { code: "RED", name: "RED - Bachelor of Arts (Honours) in English with Drama" },
        { code: "REE", name: "REE - Bachelor of Arts (Honours) in English with Education" },
        { code: "RHM", name: "RHM - Bachelor of Hospitality Management (Honours)" },
        { code: "RTM", name: "RTM - Bachelor of Tourism Management (Honours)" },
        { code: "REC", name: "REC - Bachelor of Early Childhood Education (Honours)" },
        { code: "FSSH", name: "FSSH - Faculty of Social Science and Humanities (General)" }
    ],
    "CPUS": [
        { code: "FSP", name: "FSP - Foundation in Science" },
        { code: "FAP", name: "FAP - Foundation in Arts" },
        { code: "FBP", name: "FBP - Foundation in Business" },
        { code: "FCP", name: "FCP - Foundation in Computing" },
        { code: "CPUS", name: "CPUS - Centre for Pre-University Studies (General)" }
    ]
};

function getCoursesForDepartment(deptString) {
    if (!deptString) return [];
    const deptUpper = deptString.toUpperCase();
    for (const key of Object.keys(DEPARTMENT_COURSES)) {
        if (deptUpper.includes(key)) {
            return DEPARTMENT_COURSES[key];
        }
    }
    return [];
}

const UsersModule = {
    allUsers: [],
    sortCol: null,
    sortDir: 'asc',

    _loadingPromise: null,

    async loadUsers(forceRefresh = false) {
        if (this._loadingPromise && !forceRefresh) return this._loadingPromise;
        if (forceRefresh) this._loadingPromise = null;
        this._loadingPromise = (async () => {
            try {
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                const data = await API.get('/api/users');
                if (data.success) {
                    this.allUsers = data.users || [];
                    this.filterUsers();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                }
            } catch (err) {
                showToast(err.message || 'Failed to load user list', 'error');
            } finally {
                this._loadingPromise = null;
            }
        })();
        return this._loadingPromise;
    },

    updateStats() {
        const users = this.allUsers || [];
        const total = users.length;
        const students = users.filter(u => u.role === 'Student').length;
        const staff = users.filter(u => u.role === 'Staff').length;
        const admins = users.filter(u => u.role === 'Admin' || u.role === 'Super Admin').length;
        const el = id => document.getElementById(id);
        if (el('users-kpi-total')) el('users-kpi-total').textContent = total;
        if (el('users-kpi-students')) el('users-kpi-students').textContent = students;
        if (el('users-kpi-staff')) el('users-kpi-staff').textContent = staff;
        if (el('users-kpi-admins')) el('users-kpi-admins').textContent = admins;
    },

    renderUsersTable(users) {
        const tbody = document.getElementById('users-table-body');
        if (!tbody) return;

        if (users.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: var(--text-muted);">No users found.</td></tr>`;
            return;
        }

        tbody.innerHTML = users.map(u => {
            const uid = u.user_id || u.role_id || u.id;
            const roleClass = (u.role || '').toLowerCase().replace(/\s+/g, '-');
            const cohortInfo = u.course ? `<div style="font-size:0.74rem; color:#38bdf8; margin-top:3px; font-weight:500;">${escapeHtml(u.course)}${u.year ? ` • Y${escapeHtml(u.year)}` : ''}${u.semester ? `S${escapeHtml(u.semester)}` : ''}${u.group ? ` (${escapeHtml(u.group)})` : ''}</div>` : '';
            const rawCreated = String(u.created_at || '').trim();
            const [createdDate, createdTime] = rawCreated.includes(' ') ? rawCreated.split(' ') : [rawCreated || 'N/A', ''];
            const dateHtml = createdTime
                ? `<div style="font-weight: 500; color: #cbd5e1; font-size: 0.77rem;">${createdDate}</div><div style="font-size: 0.7rem; color: var(--text-muted); font-family: monospace; margin-top: 1px;">${createdTime}</div>`
                : `<div style="color: var(--text-muted); font-size: 0.77rem;">${createdDate}</div>`;
            return `
            <tr>
                <td><strong style="font-family: monospace; color: #e2e8f0;">${uid}</strong></td>
                <td>
                    <div style="font-weight: 600; color: var(--text-primary);">${escapeHtml(u.name)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 1px;">${escapeHtml(u.email)}</div>
                </td>
                <td style="white-space: nowrap; text-align: center;"><span class="user-role-badge role-${roleClass}">${escapeHtml(u.role)}</span></td>
                <td>
                    <div style="color: #e2e8f0;">${escapeHtml(u.department || 'N/A')}</div>
                    ${cohortInfo}
                </td>
                <td style="white-space: nowrap; text-align: center;">
                    <span class="badge ${u.status === 'active' ? 'badge-active' : 'badge-deactivated'}">
                        ${u.status}
                    </span>
                </td>
                <td style="text-align: center; white-space: nowrap;">${dateHtml}</td>
                <td style="text-align: center; white-space: nowrap;">
                    <div class="users-action-btns">
                        <button class="btn btn-secondary users-btn-view" onclick="UsersModule.viewUserDetail('${uid}')">View</button>
                        ${u.status === 'active'
                            ? `<button class="btn btn-danger users-btn-toggle" onclick="UsersModule.toggleStatus('${uid}', 'deactivated')">Deactivate</button>`
                            : `<button class="btn btn-success users-btn-toggle" onclick="UsersModule.toggleStatus('${uid}', 'active')">Activate</button>`
                        }
                    </div>
                </td>
            </tr>
        `;
        }).join('');
    },

    toggleSort(col) {
        if (this.sortCol === col) {
            this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortCol = col;
            this.sortDir = 'asc';
        }
        document.querySelectorAll('.users-sort-icon').forEach(el => {
            el.classList.remove('sorted-active', 'sort-asc', 'sort-desc');
            if (el.parentElement) el.parentElement.classList.remove('sorted-active');
        });
        const activeEl = document.getElementById(`users-sort-${col}`);
        if (activeEl) {
            activeEl.classList.add('sorted-active', this.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
            if (activeEl.parentElement) activeEl.parentElement.classList.add('sorted-active');
        }
        this.filterUsers();
    },

    filterUsers() {
        const search = (document.getElementById('user-search-input')?.value || '').toLowerCase();
        const roleFilter = document.getElementById('user-role-filter')?.value || '';
        const statusFilter = document.getElementById('user-status-filter')?.value || '';

        const filtered = this.allUsers.filter(u => {
            const uid = String(u.user_id || u.role_id || u.id || '').toLowerCase();
            const matchesSearch = !search ||
                uid.includes(search) ||
                (u.name && u.name.toLowerCase().includes(search)) ||
                (u.email && u.email.toLowerCase().includes(search)) ||
                (u.department && u.department.toLowerCase().includes(search));
            const matchesRole = !roleFilter || u.role === roleFilter;
            const matchesStatus = !statusFilter || u.status === statusFilter;
            return matchesSearch && matchesRole && matchesStatus;
        });

        if (this.sortCol) {
            const col = this.sortCol;
            const dir = this.sortDir === 'asc' ? 1 : -1;
            filtered.sort((a, b) => {
                let av = a[col] != null ? a[col] : (col === 'user_id' ? (a.role_id || a.id) : '');
                let bv = b[col] != null ? b[col] : (col === 'user_id' ? (b.role_id || b.id) : '');
                if (typeof av === 'string') av = av.toLowerCase();
                if (typeof bv === 'string') bv = bv.toLowerCase();
                return av < bv ? -dir : av > bv ? dir : 0;
            });
        } else {
            // Default: sort by User ID descending (newest ID on top)
            filtered.sort((a, b) => {
                const av = String(a.user_id || a.role_id || a.id || '').toLowerCase();
                const bv = String(b.user_id || b.role_id || b.id || '').toLowerCase();
                return bv.localeCompare(av, undefined, { numeric: true });
            });
        }

        this.renderUsersTable(filtered);
    },

    clearFilters() {
        const s = document.getElementById('user-search-input');
        const r = document.getElementById('user-role-filter');
        const st = document.getElementById('user-status-filter');
        if (s) s.value = '';
        if (r) r.value = '';
        if (st) st.value = '';
        this.filterUsers();
    },

    // ── Role-based field visibility helpers ──────────────────────────────
    _applyDetailRoleFields(role) {
        const academicSection = document.getElementById('detail-academic-section');
        const academicTitle   = document.getElementById('detail-academic-title-text');
        const courseWrap      = document.getElementById('detail-field-course');
        const studentFields   = document.querySelectorAll('.detail-student-field');
        const isStudent       = role === 'Student';
        const isStaff         = role === 'Staff';
        const hasAcademic     = isStudent || isStaff;

        if (academicSection) {
            academicSection.style.display = hasAcademic ? 'block' : 'none';
        }
        if (academicTitle) {
            academicTitle.textContent = isStudent ? 'Student Academic & Cohort Information' : 'Staff Academic Programme';
        }
        if (courseWrap) {
            courseWrap.style.display = hasAcademic ? 'block' : 'none';
        }
        studentFields.forEach(el => {
            el.style.display = isStudent ? 'block' : 'none';
        });

        // Clear hidden fields so stale values aren't sent
        if (!hasAcademic) {
            const c = document.getElementById('detail-user-course'); if (c) c.value = '';
        }
        if (!isStudent) {
            ['detail-user-year','detail-user-semester','detail-user-batch','detail-user-group']
                .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        }
    },

    _applyCreateRoleFields(role) {
        const courseWrap   = document.getElementById('create-field-course');
        const studentWrap  = document.getElementById('create-student-fields');
        const isStudent    = role === 'Student';
        const isStaff      = role === 'Staff';
        if (courseWrap)  courseWrap.style.display  = (isStudent || isStaff) ? 'block' : 'none';
        if (studentWrap) studentWrap.style.display = isStudent ? 'block' : 'none';
    },
    // ─────────────────────────────────────────────────────────────────────

    openUserDetail(userId) {
        return this.viewUserDetail(userId);
    },

    async viewUserDetail(userId) {
        if (!userId) return;
        const target = String(userId).trim().toLowerCase();
        let user = (this.allUsers || []).find(u => 
            String(u.user_id || '').toLowerCase() === target ||
            String(u.id || '').toLowerCase() === target ||
            String(u.email || '').toLowerCase() === target ||
            String(u.name || '').toLowerCase() === target
        );
        if (!user) {
            try {
                const res = await API.get(`/api/users/${encodeURIComponent(userId)}`);
                if (res && res.success && res.user) {
                    user = res.user;
                    if (!this.allUsers) this.allUsers = [];
                    if (!this.allUsers.find(u => String(u.user_id || u.id) === String(user.user_id || user.id))) {
                        this.allUsers.push(user);
                    }
                }
            } catch (e) {
                console.warn('[UsersModule] Failed to fetch user detail by ID:', userId, e);
            }
        }
        if (!user) return;

        const initials = (user.name || 'User').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        const avatarInitialsEl = document.getElementById('detail-avatar-initials');
        if (avatarInitialsEl) avatarInitialsEl.textContent = initials;

        const headerNameEl = document.getElementById('detail-header-name');
        if (headerNameEl) headerNameEl.textContent = user.name;

        const headerEmailEl = document.getElementById('detail-header-email');
        if (headerEmailEl) headerEmailEl.textContent = user.email;

        const roleTagEl = document.getElementById('detail-header-role-tag');
        const roleClass = (user.role || '').toLowerCase().replace(/\s+/g, '-');
        if (roleTagEl) {
            roleTagEl.textContent = user.role;
            roleTagEl.className = `user-role-badge role-${roleClass}`;
            roleTagEl.style.display = 'inline-flex';
        }

        const statusBadgeEl = document.getElementById('detail-view-status-badge');
        if (statusBadgeEl) {
            statusBadgeEl.textContent = `${user.status.toUpperCase()} ACCOUNT`;
            statusBadgeEl.className = `badge ${user.status === 'active' ? 'badge-active' : 'badge-deactivated'}`;
        }

        const uid = user.user_id || user.role_id || user.id;
        document.getElementById('detail-user-id').value = user.user_id || user.id;
        document.getElementById('detail-user-id-display').value = uid;
        document.getElementById('detail-user-email').value = user.email;
        document.getElementById('detail-user-name').value = user.name;
        // Populate department dropdown (with smart canonical matching)
        const normalizeDepartmentName = (raw) => {
            if (!raw) return '';
            const lower = raw.toLowerCase().trim();
            if (lower.includes('comput') || lower.includes('focs') || lower.includes('software') || lower.includes('se department')) {
                return 'Faculty of Computing and Information Technology (FOCS)';
            }
            if (lower.includes('it services') || lower.includes('itd') || lower === 'it') {
                return 'Department of Information Technology (ITD)';
            }
            if (lower.includes('applied') || lower.includes('foas')) {
                return 'Faculty of Applied Sciences (FOAS)';
            }
            if (lower.includes('built') || lower.includes('fobe')) {
                return 'Faculty of Built Environment (FOBE)';
            }
            if (lower.includes('communication') || lower.includes('fcci') || lower.includes('creative')) {
                return 'Faculty of Communication and Creative Industries (FCCI)';
            }
            if (lower.includes('social') || lower.includes('fssh') || lower.includes('humanities')) {
                return 'Faculty of Social Science and Humanities (FSSH)';
            }
            if (lower.includes('pre-u') || lower.includes('cpus') || lower.includes('foundation')) {
                return 'Centre for Pre-University Studies (CPUS)';
            }
            if (lower.includes('student affairs') || lower.includes('dsa')) {
                return 'Department of Student Affairs (DSA)';
            }
            if (lower.includes('exam') || lower.includes('deca')) {
                return 'Department of Examinations and Credit Accumulation (DECA)';
            }
            if (lower.includes('registrar')) {
                return 'Department of Registrar';
            }
            if (lower.includes('bursary')) {
                return 'Department of Bursary';
            }
            if (lower.includes('library')) {
                return 'Library Services';
            }
            if (lower.includes('president')) {
                return "President's Office";
            }
            return raw;
        };

        let matchedValue = '';  // hoisted so courseSelect block can access it
        const deptSelect = document.getElementById('detail-user-department');
        if (deptSelect) {
            const rawDept = normalizeDepartmentName(user.department || '');
            for (let opt of deptSelect.options) {
                if (opt.value && rawDept) {
                    if (opt.value.toLowerCase() === rawDept.toLowerCase()) {
                        matchedValue = opt.value;
                        break;
                    }
                    const cleanOpt = opt.value.split('(')[0].trim().toLowerCase();
                    const cleanRaw = rawDept.split('(')[0].trim().toLowerCase();
                    if (cleanOpt && cleanRaw && (cleanOpt === cleanRaw || opt.value.toLowerCase().includes(cleanRaw) || rawDept.toLowerCase().includes(cleanOpt))) {
                        matchedValue = opt.value;
                        break;
                    }
                }
            }
            if (!matchedValue && deptSelect.options.length > 1) {
                matchedValue = 'Faculty of Computing and Information Technology (FOCS)';
            }
            deptSelect.value = matchedValue || '';
        }

        // Populate course dropdown filtered by department
        const courseSelect = document.getElementById('detail-user-course');
        if (courseSelect) {
            const courses = getCoursesForDepartment(matchedValue);
            courseSelect.innerHTML = '';
            const defaultOpt = document.createElement('option');
            defaultOpt.value = '';
            defaultOpt.textContent = courses.length > 0 ? '-- Select Course / Programme --' : '-- No Courses for this Department --';
            courseSelect.appendChild(defaultOpt);

            const courseVal = (user.course || '').trim();
            let matched = false;
            courses.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.code;
                opt.textContent = c.name;
                if (c.code.toLowerCase() === courseVal.toLowerCase()) {
                    opt.selected = true;
                    matched = true;
                }
                courseSelect.appendChild(opt);
            });

            if (courseVal && !matched) {
                const customOpt = document.createElement('option');
                customOpt.value = courseVal;
                customOpt.textContent = `${courseVal} (Current)`;
                customOpt.selected = true;
                courseSelect.appendChild(customOpt);
            }
        }

        document.getElementById('detail-user-year').value = (user.year !== null && user.year !== undefined) ? user.year : '';
        document.getElementById('detail-user-semester').value = (user.semester !== null && user.semester !== undefined) ? user.semester : '';
        document.getElementById('detail-user-batch').value = user.batch || '';
        document.getElementById('detail-user-group').value = this._extractGroupNumber(user.group || '');
        document.getElementById('detail-user-role').value = user.role;
        document.getElementById('detail-user-status').value = user.status;
        document.getElementById('detail-user-created-at').value = user.created_at || 'N/A';

        // Show/hide academic fields based on role
        this._applyDetailRoleFields(user.role);

        // Re-apply on role change
        const roleSelect = document.getElementById('detail-user-role');
        if (roleSelect) {
            roleSelect.onchange = () => this._applyDetailRoleFields(roleSelect.value);
        }

        const listView = document.getElementById('user-list-view');
        const detailView = document.getElementById('user-detail-view');
        if (listView) listView.style.display = 'none';
        if (detailView) detailView.style.display = 'block';
    },

    backToList() {
        const listView = document.getElementById('user-list-view');
        const detailView = document.getElementById('user-detail-view');
        if (listView) listView.style.display = 'block';
        if (detailView) detailView.style.display = 'none';
    },

    onDepartmentChange(context) {
        const deptEl = document.getElementById(`${context}-user-department`);
        const courseEl = document.getElementById(`${context}-user-course`);
        if (!deptEl || !courseEl) return;

        const deptVal = deptEl.value;
        const courses = getCoursesForDepartment(deptVal);
        const currentCourse = courseEl.value;

        courseEl.innerHTML = '';
        if (courses.length > 0) {
            const defaultOpt = document.createElement('option');
            defaultOpt.value = '';
            defaultOpt.textContent = '-- Select Course / Programme --';
            courseEl.appendChild(defaultOpt);

            let matched = false;
            courses.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.code;
                opt.textContent = c.name;
                if (c.code.toLowerCase() === currentCourse.toLowerCase()) {
                    opt.selected = true;
                    matched = true;
                }
                courseEl.appendChild(opt);
            });

            if (!matched) {
                courseEl.value = '';
            }
        } else {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = '-- No Courses for this Department --';
            courseEl.appendChild(opt);
            courseEl.value = '';
        }
    },

    _extractGroupNumber(rawGroup) {
        const s = String(rawGroup || '').trim();
        if (!s) return '';
        const m = s.match(/(\d+)/);
        return m ? m[1] : s;
    },

    _validateStudentCohortFields(yearRaw, semesterRaw, batchRaw, groupRaw) {
        const yearStr = String(yearRaw ?? '').trim();
        const semStr = String(semesterRaw ?? '').trim();
        const batchStr = String(batchRaw ?? '').trim();
        const groupStr = String(groupRaw ?? '').trim();

        if (!yearStr || !semStr || !batchStr || !groupStr) {
            return { ok: false, error: 'Study Year, Semester, Intake Batch, and Tutorial Group are required for Student accounts.' };
        }
        if (!/^\d+$/.test(yearStr) || parseInt(yearStr, 10) < 1 || parseInt(yearStr, 10) > 5) {
            return { ok: false, error: 'Study Year must be a number between 1 and 5.' };
        }
        if (!/^\d+$/.test(semStr) || parseInt(semStr, 10) < 1 || parseInt(semStr, 10) > 3) {
            return { ok: false, error: 'Semester must be a number between 1 and 3.' };
        }
        if (!/^\d{6}$/.test(batchStr)) {
            return { ok: false, error: 'Intake Batch must be exactly 6 digits (e.g. 202506).' };
        }
        if (!/^[1-9]\d*$/.test(groupStr)) {
            return { ok: false, error: 'Tutorial Group must be a valid positive number only (e.g. 1, 2, 3).' };
        }

        return {
            ok: true,
            year: parseInt(yearStr, 10),
            semester: parseInt(semStr, 10),
            batch: batchStr,
            group: `Group ${parseInt(groupStr, 10)}`
        };
    },

    async saveUserDetailChanges(e) {
        e.preventDefault();
        const userId = document.getElementById('detail-user-id').value;
        const name = (document.getElementById('detail-user-name')?.value || '').trim();
        const department = (document.getElementById('detail-user-department')?.value || '').trim();
        const role = document.getElementById('detail-user-role')?.value || 'Student';
        const status = document.getElementById('detail-user-status')?.value || 'active';
        const course = (document.getElementById('detail-user-course')?.value || '').trim();
        let year = document.getElementById('detail-user-year')?.value || null;
        let semester = document.getElementById('detail-user-semester')?.value || null;
        let batch = (document.getElementById('detail-user-batch')?.value || '').trim();
        let group = (document.getElementById('detail-user-group')?.value || '').trim();

        if (!name) {
            showToast('Full name is required', 'error');
            return;
        }

        if (!department) {
            showToast('Department / Faculty is mandatory and cannot be empty', 'error');
            return;
        }

        // Staff and Student require course
        if ((role === 'Student' || role === 'Staff') && !course) {
            showToast(`Course / Programme is mandatory for ${role} accounts`, 'error');
            return;
        }

        // Student additionally requires strictly formatted numeric year, semester, batch, group
        if (role === 'Student') {
            const check = this._validateStudentCohortFields(year, semester, batch, group);
            if (!check.ok) {
                showToast(check.error, 'error');
                return;
            }
            year = check.year;
            semester = check.semester;
            batch = check.batch;
            group = check.group;
        } else {
            year = null;
            semester = null;
            batch = '';
            group = '';
        }

        try {
            const data = await API.put(`/api/users/${userId}`, { name, department, role, status, course, year, semester, batch, group });
            if (data.success) {
                showToast('User profile updated successfully', 'success');
                const curUser = (window.AuthManager && window.AuthManager.currentUser) || {};
                const myId = String(curUser.user_id || curUser.id || window._currentAdmin?.userId || '').trim();
                if (myId && String(userId).trim() === myId && role !== 'Super Admin') {
                    // Self-demoted from Super Admin — AuthManager realtime listener handles session transition;
                    // avoid firing extra /api/users requests that would trigger duplicate 403 toasts.
                    return;
                }
                // Stay on edit page — reload data and re-open same user detail
                await this.loadUsers();
                this.viewUserDetail(userId);
            }
        } catch (err) {
            if (!err || !err._toastShown) {
                showToast((err && err.message) || 'Failed to update user profile', 'error');
            }
        }
    },

    openCreateModal() {
        const nameEl = document.getElementById('create-user-name');
        const emailEl = document.getElementById('create-user-email');
        const deptEl = document.getElementById('create-user-department');
        const roleEl = document.getElementById('create-user-role');
        const courseEl = document.getElementById('create-user-course');

        if (nameEl) nameEl.value = '';
        if (emailEl) emailEl.value = '';
        if (deptEl) deptEl.value = '';
        if (roleEl) roleEl.value = 'Student';
        if (courseEl) {
            courseEl.innerHTML = '<option value="">-- Select Department First --</option>';
            courseEl.value = '';
        }

        // Clear academic fields
        ['create-user-year','create-user-semester','create-user-batch','create-user-group']
            .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });

        // Apply visibility for default role (Student)
        this._applyCreateRoleFields('Student');

        // Re-apply on role change
        if (roleEl) {
            roleEl.onchange = () => this._applyCreateRoleFields(roleEl.value);
        }

        const modal = document.getElementById('user-create-modal');
        if (modal) modal.classList.add('active');
    },

    closeCreateModal() {
        const modal = document.getElementById('user-create-modal');
        if (modal) modal.classList.remove('active');
    },

    async saveUserCreate(e) {
        e.preventDefault();
        if (this._creatingUser) return;

        const name = (document.getElementById('create-user-name')?.value || '').trim();
        const email = (document.getElementById('create-user-email')?.value || '').trim();
        const department = (document.getElementById('create-user-department')?.value || '').trim();
        const role = document.getElementById('create-user-role')?.value || 'Student';
        const course = (document.getElementById('create-user-course')?.value || '').trim();
        let year = document.getElementById('create-user-year')?.value || null;
        let semester = document.getElementById('create-user-semester')?.value || null;
        let batch = (document.getElementById('create-user-batch')?.value || '').trim();
        let group = (document.getElementById('create-user-group')?.value || '').trim();

        if (!name || !email) {
            showToast('Full name and email are required', 'error');
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showToast('Invalid email format. Please enter a valid email address (e.g. name@tarc.edu.my or name@student.tarc.edu.my).', 'error');
            return;
        }

        if (!/^[^\s@]+@(tarc\.edu\.my|student\.tarc\.edu\.my)$/i.test(email)) {
            showToast('Only @tarc.edu.my or @student.tarc.edu.my email addresses are allowed.', 'error');
            return;
        }

        if (!department) {
            showToast('Department / Faculty is mandatory and cannot be empty', 'error');
            return;
        }

        // Staff and Student require course
        if ((role === 'Student' || role === 'Staff') && !course) {
            showToast(`Course / Programme is mandatory for ${role} accounts`, 'error');
            return;
        }

        // Student additionally requires strictly formatted numeric year, semester, batch, group
        if (role === 'Student') {
            const check = this._validateStudentCohortFields(year, semester, batch, group);
            if (!check.ok) {
                showToast(check.error, 'error');
                return;
            }
            year = check.year;
            semester = check.semester;
            batch = check.batch;
            group = check.group;
        } else {
            year = null;
            semester = null;
            batch = '';
            group = '';
        }

        const submitBtn = document.getElementById('btn-create-user-submit') || e.target?.querySelector('button[type="submit"]');
        const cancelBtn = document.getElementById('btn-create-user-cancel');
        const origBtnHtml = submitBtn ? submitBtn.innerHTML : 'Create Account';

        this._creatingUser = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.style.opacity = '0.8';
            submitBtn.innerHTML = `<span class="spinner-border" style="width:14px;height:14px;border-width:2px;"></span><span>Creating Account...</span>`;
        }
        if (cancelBtn) cancelBtn.disabled = true;

        try {
            const data = await API.post('/api/users', { name, email, department, role, course, year, semester, batch, group });
            if (data.success) {
                showToast(data.message || 'User account created successfully', 'success');
                this.closeCreateModal();
                if (data.user) {
                    this.allUsers.unshift(data.user);
                    const scrollY = window.scrollY || document.documentElement.scrollTop;
                    this.filterUsers();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                } else {
                    this.loadUsers();
                }
            }
        } catch (err) {
            showToast(err.message || 'Failed to create user account', 'error');
        } finally {
            this._creatingUser = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.style.opacity = '';
                submitBtn.innerHTML = origBtnHtml;
            }
            if (cancelBtn) cancelBtn.disabled = false;
        }
    },

    async toggleStatus(userId, newStatus) {
        const action = newStatus === 'active' ? 'activate' : 'deactivate';
        const title = newStatus === 'active' ? 'Activate Account' : 'Deactivate Account';
        const confirmed = await showConfirmModal(
            `Are you sure you want to ${action} this user account?`,
            title,
            newStatus === 'active' ? 'Activate' : 'Deactivate'
        );
        if (!confirmed) return;

        try {
            const data = await API.patch(`/api/users/${userId}/status`, { status: newStatus });
            if (data.success) {
                showToast(data.message, 'success');
                const user = this.allUsers.find(u => (u.user_id === userId || u.id === userId));
                if (user) user.status = newStatus;
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                this.filterUsers();
                this.updateStats();
                window.scrollTo({ top: scrollY, behavior: 'instant' });
            }
        } catch (err) {
            showToast(err.message || 'Failed to update user status', 'error');
        }
    },

    openEditModal(userId) {
        const user = this.allUsers.find(u => (u.user_id === userId || u.id === userId));
        if (!user) return;

        const idEl = document.getElementById('edit-user-id');
        const nameEl = document.getElementById('edit-user-name');
        const deptEl = document.getElementById('edit-user-department');
        const roleEl = document.getElementById('edit-user-role');

        if (idEl) idEl.value = user.id;
        if (nameEl) nameEl.value = user.name;
        if (deptEl) {
            const rawDept = user.department || '';
            // Smart canonical matching for department
            let matchedDept = '';
            const lower = rawDept.toLowerCase().trim();
            if (lower.includes('comput') || lower.includes('focs') || lower.includes('software') || lower.includes('se department')) {
                matchedDept = 'Faculty of Computing and Information Technology (FOCS)';
            } else if (lower.includes('it services') || lower.includes('itd') || lower === 'it') {
                matchedDept = 'Department of Information Technology (ITD)';
            } else if (lower.includes('applied') || lower.includes('foas')) {
                matchedDept = 'Faculty of Applied Sciences (FOAS)';
            } else if (lower.includes('built') || lower.includes('fobe')) {
                matchedDept = 'Faculty of Built Environment (FOBE)';
            } else if (lower.includes('communication') || lower.includes('fcci') || lower.includes('creative')) {
                matchedDept = 'Faculty of Communication and Creative Industries (FCCI)';
            } else if (lower.includes('social') || lower.includes('fssh') || lower.includes('humanities')) {
                matchedDept = 'Faculty of Social Science and Humanities (FSSH)';
            } else if (lower.includes('pre-u') || lower.includes('cpus') || lower.includes('foundation')) {
                matchedDept = 'Centre for Pre-University Studies (CPUS)';
            } else if (lower.includes('student affairs') || lower.includes('dsa')) {
                matchedDept = 'Department of Student Affairs (DSA)';
            } else if (lower.includes('examinations') || lower.includes('deca')) {
                matchedDept = 'Department of Examinations and Credit Accumulation (DECA)';
            } else if (lower.includes('registrar')) {
                matchedDept = 'Department of Registrar';
            } else if (lower.includes('bursary')) {
                matchedDept = 'Department of Bursary';
            } else {
                matchedDept = rawDept;
            }

            deptEl.value = matchedDept;
            if (rawDept && !deptEl.value) {
                for (let opt of deptEl.options) {
                    if (opt.value && opt.value.toLowerCase().includes(lower)) {
                        deptEl.value = opt.value;
                        break;
                    }
                }
            }
            if (rawDept && !deptEl.value) {
                const opt = document.createElement('option');
                opt.value = rawDept;
                opt.textContent = rawDept;
                opt.selected = true;
                deptEl.appendChild(opt);
            }
        }
        if (roleEl) roleEl.value = user.role;

        const modal = document.getElementById('user-edit-modal');
        if (modal) modal.classList.add('active');
    },

    closeEditModal() {
        const modal = document.getElementById('user-edit-modal');
        if (modal) modal.classList.remove('active');
    },

    async saveUserEdit(e) {
        e.preventDefault();
        const userId = document.getElementById('edit-user-id')?.value;
        const name = document.getElementById('edit-user-name')?.value;
        const department = document.getElementById('edit-user-department')?.value;
        const role = document.getElementById('edit-user-role')?.value;

        try {
            const data = await API.put(`/api/users/${userId}`, { name, department, role });
            if (data.success) {
                showToast('User account updated successfully', 'success');
                this.closeEditModal();
                const user = this.allUsers.find(u => (u.user_id === userId || u.id === userId));
                if (user) {
                    user.name = name;
                    user.department = department;
                    user.role = role;
                }
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                this.filterUsers();
                this.updateStats();
                window.scrollTo({ top: scrollY, behavior: 'instant' });
            }
        } catch (err) {
            showToast(err.message || 'Failed to update user account', 'error');
        }
    },

    _selectedImportFile: null,

    openImportModal() {
        this._selectedImportFile = null;
        const fileInput = document.getElementById('user-import-file-input');
        if (fileInput) fileInput.value = '';

        const nameEl = document.getElementById('user-import-selected-name');
        if (nameEl) {
            nameEl.textContent = '';
            nameEl.style.display = 'none';
        }

        const resultsBox = document.getElementById('user-import-results-box');
        if (resultsBox) resultsBox.style.display = 'none';

        const submitBtn = document.getElementById('btn-submit-import');
        if (submitBtn) submitBtn.disabled = true;

        const modal = document.getElementById('user-import-modal');
        if (modal) modal.classList.add('active');
    },

    closeImportModal() {
        const modal = document.getElementById('user-import-modal');
        if (modal) modal.classList.remove('active');
        this._selectedImportFile = null;
    },

    handleImportFileSelect(e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        this._selectedImportFile = file;

        const nameEl = document.getElementById('user-import-selected-name');
        if (nameEl) {
            const sizeKb = (file.size / 1024).toFixed(1);
            nameEl.textContent = `Selected: ${file.name} (${sizeKb} KB)`;
            nameEl.style.display = 'block';
        }

        const submitBtn = document.getElementById('btn-submit-import');
        if (submitBtn) submitBtn.disabled = false;
    },

    async submitImport() {
        if (!this._selectedImportFile) {
            showToast('Please select an Excel or CSV file first', 'warning');
            return;
        }

        const submitBtn = document.getElementById('btn-submit-import');
        const spinner = document.getElementById('import-btn-spinner');
        const textSpan = document.getElementById('import-btn-text');

        if (submitBtn) submitBtn.disabled = true;
        if (spinner) spinner.style.display = 'inline-block';
        if (textSpan) textSpan.textContent = 'Importing Users...';

        const resultsBox = document.getElementById('user-import-results-box');
        const resultsHeader = document.getElementById('user-import-results-header');
        const resultsCounts = document.getElementById('user-import-results-counts');
        const resultsErrors = document.getElementById('user-import-results-errors');

        if (resultsBox) resultsBox.style.display = 'none';

        try {
            const formData = new FormData();
            formData.append('file', this._selectedImportFile);

            const res = await API.upload('/api/users/import', formData);
            if (res && res.success) {
                const data = res.data || {};
                if (typeof window.markSelfAction === 'function') {
                    if (data.log_id) window.markSelfAction(data.log_id);
                    if (Array.isArray(data.created_users)) {
                        data.created_users.forEach(u => {
                            const uid = u && (u.user_id || u.id);
                            if (uid) window.markSelfAction(uid);
                        });
                    }
                }
                showToast(res.message || 'Import completed', data.failed === 0 ? 'success' : 'warning');

                if (resultsBox) {
                    resultsBox.style.display = 'block';
                    if (resultsHeader) {
                        resultsHeader.innerHTML = data.failed === 0
                            ? '<span style="color: #34d399;">✓ All User Accounts Successfully Imported</span>'
                            : '<span style="color: #fbbf24;">⚠️ Import Finished with Warnings</span>';
                    }
                    if (resultsCounts) {
                        resultsCounts.innerHTML = `
                            <span>Total Rows: <strong>${data.total || 0}</strong></span>
                            <span style="color: #34d399;">Successfully Created: <strong>${data.imported || 0}</strong></span>
                            <span style="color: #f87171;">Failed / Skipped: <strong>${data.failed || 0}</strong></span>
                        `;
                    }
                    if (resultsErrors) {
                        if (data.errors && data.errors.length > 0) {
                            resultsErrors.style.display = 'block';
                            resultsErrors.innerHTML = '<strong>Row Issues:</strong><br>' + data.errors.map(err => `• ${err}`).join('<br>');
                        } else {
                            resultsErrors.style.display = 'none';
                            resultsErrors.innerHTML = '';
                        }
                    }
                }

                await this.loadUsers();
            } else {
                throw new Error(res.message || 'Import failed');
            }
        } catch (err) {
            console.error('[UsersModule] Import error:', err);
            showToast(err.message || 'Failed to import users from file', 'error');

            if (resultsBox) {
                resultsBox.style.display = 'block';
                if (resultsHeader) resultsHeader.innerHTML = '<span style="color: #f87171;">✕ Import Failed</span>';
                if (resultsCounts) resultsCounts.innerHTML = '';
                if (resultsErrors) {
                    resultsErrors.style.display = 'block';
                    resultsErrors.textContent = err.message || 'An error occurred while parsing or importing the file.';
                }
            }
        } finally {
            if (submitBtn) submitBtn.disabled = false;
            if (spinner) spinner.style.display = 'none';
            if (textSpan) textSpan.textContent = 'Import & Create Users';
        }
    }
};
