const DashboardModule = {
    allLogs: [],
    todayLogs: [],
    todayLogsPage: 1,
    allLogsPage: 1,
    pageSize: 10,
    sortCol: null,
    sortDir: 'asc',
    forumChartInstance: null,
    lostFoundChartInstance: null,

    getLocalDateStr(d) {
        const date = d || new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    },

    formatLogId(rawId) {
        if (!rawId && rawId !== 0) return 'N/A';
        const str = String(rawId).trim();
        if (str.startsWith('L')) return str;
        const num = parseInt(str, 10);
        return isNaN(num) ? str : `L${String(num).padStart(10, '0')}`;
    },

    async loadMetrics() {
        try {
            const todayStr = this.getLocalDateStr(new Date());
            const dateBadgeEl = document.getElementById('dashboard-today-date-badge');
            if (dateBadgeEl) {
                dateBadgeEl.textContent = `Today: ${todayStr}`;
            }

            const data = await API.get('/api/dashboard/overview');
            if (!data || !data.success) return;

            const kpi = data.kpi || {};
            const kpiActivity = document.getElementById('kpi-activity-count');
            const kpiForum = document.getElementById('kpi-forum-count');
            const kpiReplacement = document.getElementById('kpi-replacement-count');
            const kpiLostFoundTotal = document.getElementById('kpi-lostfound-count');
            const kpiLostCountEl = document.getElementById('kpi-today-lost-count');
            const kpiFoundCountEl = document.getElementById('kpi-today-found-count');
            const kpiNewUsers = document.getElementById('kpi-new-users-count');
            const kpiLeave = document.getElementById('kpi-leave-count');

            if (kpiActivity) kpiActivity.textContent = kpi.activity_count || 0;
            if (kpiForum) kpiForum.textContent = kpi.forum_count || 0;
            if (kpiReplacement) kpiReplacement.textContent = kpi.replacement_count || 0;
            if (kpiLostFoundTotal) kpiLostFoundTotal.textContent = kpi.lost_found_total || 0;
            if (kpiLostCountEl) kpiLostCountEl.textContent = kpi.lost_count || 0;
            if (kpiFoundCountEl) kpiFoundCountEl.textContent = kpi.found_count || 0;
            if (kpiNewUsers) kpiNewUsers.textContent = kpi.new_users_count || 0;
            if (kpiLeave) kpiLeave.textContent = kpi.leave_count || 0;

            const charts = data.charts || {};
            this.renderChartsFromData(
                charts.labels || [],
                charts.forum || [],
                charts.lost || [],
                charts.found || [],
                charts.forum_total || 0
            );

            this.renderTodayActivities(data.recent_activities || []);
        } catch (err) {
            console.error("[Dashboard Load Error]", err);
        }
    },

    renderChartsFromData(labels, forumData, lostData, foundData, total7DayPosts) {
        const forumTotalBadge = document.getElementById('forum-7day-total-badge');
        if (forumTotalBadge) forumTotalBadge.textContent = `7-Day Total: ${total7DayPosts}`;

        const darkChartOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    titleColor: '#f8fafc',
                    bodyColor: '#cbd5e1',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8', font: { size: 11, family: 'Inter, sans-serif' } }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: {
                        color: '#94a3b8',
                        font: { size: 11, family: 'Inter, sans-serif' },
                        precision: 0,
                        stepSize: 1
                    }
                }
            }
        };

        const forumCanvas = document.getElementById('forum-posts-chart');
        if (forumCanvas && typeof Chart !== 'undefined') {
            if (this.forumChartInstance) this.forumChartInstance.destroy();
            const ctx = forumCanvas.getContext('2d');
            const gradient = ctx.createLinearGradient(0, 0, 0, 200);
            gradient.addColorStop(0, '#6366f1');
            gradient.addColorStop(1, '#06b6d4');

            this.forumChartInstance = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Forum Posts',
                        data: forumData,
                        backgroundColor: gradient,
                        borderRadius: 6,
                        barThickness: 24
                    }]
                },
                options: darkChartOptions
            });
        }

        const lfCanvas = document.getElementById('lostfound-chart');
        if (lfCanvas && typeof Chart !== 'undefined') {
            if (this.lostFoundChartInstance) this.lostFoundChartInstance.destroy();
            const ctx2 = lfCanvas.getContext('2d');

            this.lostFoundChartInstance = new Chart(ctx2, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'Lost Items',
                            data: lostData,
                            backgroundColor: '#f43f5e',
                            borderRadius: 6,
                            barThickness: 16
                        },
                        {
                            label: 'Found Items',
                            data: foundData,
                            backgroundColor: '#10b981',
                            borderRadius: 6,
                            barThickness: 16
                        }
                    ]
                },
                options: {
                    ...darkChartOptions,
                    plugins: {
                        ...darkChartOptions.plugins,
                        tooltip: {
                            ...darkChartOptions.plugins.tooltip,
                            mode: 'index',
                            intersect: false
                        }
                    }
                }
            });
        }
    },

    _buildPaginationHtml(totalItems, currentPage, pageSize, onPageClickFnName) {
        if (totalItems <= pageSize) return '';
        const totalPages = Math.ceil(totalItems / pageSize);
        const page = Math.max(1, Math.min(currentPage, totalPages));
        const startIdx = (page - 1) * pageSize + 1;
        const endIdx = Math.min(page * pageSize, totalItems);

        // Compute visible page numbers with ellipsis windowing
        const pages = [];
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            pages.push(1);
            let startP = Math.max(2, page - 1);
            let endP = Math.min(totalPages - 1, page + 1);
            if (page <= 3) {
                startP = 2;
                endP = 4;
            } else if (page >= totalPages - 2) {
                startP = totalPages - 3;
                endP = totalPages - 1;
            }
            if (startP > 2) pages.push('...');
            for (let i = startP; i <= endP; i++) pages.push(i);
            if (endP < totalPages - 1) pages.push('...');
            pages.push(totalPages);
        }

        const pageBtnsHtml = pages.map(p => {
            if (p === '...') {
                return `<span class="logs-page-ellipsis">…</span>`;
            }
            const activeClass = p === page ? 'active' : '';
            return `<button type="button" class="logs-page-btn ${activeClass}" onclick="${onPageClickFnName}(${p})" title="Page ${p}">${p}</button>`;
        }).join('');

        return `
            <div class="logs-pagination-bar">
                <div class="logs-pagination-info">
                    Showing <strong>${startIdx}–${endIdx}</strong> of <strong>${totalItems}</strong> records &nbsp;·&nbsp; Page <strong>${page}</strong> of <strong>${totalPages}</strong>
                </div>
                <div class="logs-pagination-controls">
                    <button type="button" class="logs-page-btn" onclick="${onPageClickFnName}(1)" ${page === 1 ? 'disabled' : ''} title="First Page">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="11 17 6 12 11 7"></polyline><polyline points="18 17 13 12 18 7"></polyline></svg>
                    </button>
                    <button type="button" class="logs-page-btn" onclick="${onPageClickFnName}(${page - 1})" ${page === 1 ? 'disabled' : ''} title="Previous Page">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"></polyline></svg>
                    </button>
                    ${pageBtnsHtml}
                    <button type="button" class="logs-page-btn" onclick="${onPageClickFnName}(${page + 1})" ${page === totalPages ? 'disabled' : ''} title="Next Page">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    </button>
                    <button type="button" class="logs-page-btn" onclick="${onPageClickFnName}(${totalPages})" ${page === totalPages ? 'disabled' : ''} title="Last Page">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="13 17 18 12 13 7"></polyline><polyline points="6 17 11 12 6 7"></polyline></svg>
                    </button>
                </div>
            </div>
        `;
    },

    goToTodayLogsPage(page) {
        const totalPages = Math.max(1, Math.ceil((this.todayLogs || []).length / this.pageSize));
        this.todayLogsPage = Math.max(1, Math.min(page, totalPages));
        this.renderTodayActivities(this.todayLogs, true);
    },

    goToAllLogsPage(page) {
        this.allLogsPage = Math.max(1, page);
        this.filterAllLogs(true);
    },

    onLogFilterChange() {
        this.allLogsPage = 1;
        this.filterAllLogs();
    },

    renderTodayActivities(todayLogs, keepPage = false) {
        if (Array.isArray(todayLogs)) {
            this.todayLogs = todayLogs;
        }
        const logs = this.todayLogs || [];
        const feedContainer = document.getElementById('recent-activity-list');
        const badgeEl = document.getElementById('today-logs-count-badge');
        if (badgeEl) badgeEl.textContent = `${logs.length} Records`;
        if (!feedContainer) return;

        if (logs.length === 0) {
            this.todayLogsPage = 1;
            feedContainer.innerHTML = `
                <div style="text-align: center; padding: 36px 16px; color: var(--text-muted);">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom: 8px; opacity: 0.5;">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="12" y1="8" x2="12" y2="12"></line>
                        <line x1="12" y1="16" x2="12.01" y2="16"></line>
                    </svg>
                    <p style="font-size: 0.9rem; margin-bottom: 2px;">No activity logs recorded for today.</p>
                    <span style="font-size: 0.78rem; opacity: 0.7;">New administrative actions will appear here in real-time.</span>
                </div>
            `;
            return;
        }

        const totalPages = Math.max(1, Math.ceil(logs.length / this.pageSize));
        if (!keepPage && this.todayLogsPage > totalPages) {
            this.todayLogsPage = 1;
        }
        this.todayLogsPage = Math.max(1, Math.min(this.todayLogsPage || 1, totalPages));
        const startIdx = (this.todayLogsPage - 1) * this.pageSize;
        const pageLogs = logs.slice(startIdx, startIdx + this.pageSize);

        const itemsHtml = pageLogs.map(log => {
            const role = log.admin_role || (log.admin_name && log.admin_name.toLowerCase().includes('super') ? 'Super Admin' : 'Admin');
            const roleClass = role.toLowerCase().replace(/\s+/g, '-');
            return `
                <div class="activity-item glass-card" style="margin-bottom: 10px; padding: 14px 16px; display:flex; justify-content:space-between; align-items:center; flex-wrap: wrap; gap: 10px;">
                    <div style="flex: 1; min-width: 240px;">
                        <div style="display:flex; align-items:center; gap: 8px; margin-bottom: 4px;">
                            <span class="badge badge-active" style="font-size: 0.72rem;">${escapeHtml(log.action_type || 'Admin Action')}</span>
                            <span class="user-role-badge role-${roleClass}">${escapeHtml(role)}</span>
                            <strong style="font-size: 0.88rem; color: var(--text-primary);">${escapeHtml(log.admin_name)}</strong>
                        </div>
                        <p style="font-size: 0.83rem; color: var(--text-secondary); margin: 0;">${escapeHtml(log.description)}</p>
                    </div>
                    <span style="font-size: 0.75rem; color: var(--text-muted); white-space: nowrap;">${log.created_at || 'Today'}</span>
                </div>
            `;
        }).join('');

        const paginationHtml = this._buildPaginationHtml(
            logs.length,
            this.todayLogsPage,
            this.pageSize,
            'DashboardModule.goToTodayLogsPage'
        );

        feedContainer.innerHTML = itemsHtml + paginationHtml;
    },

    render7DayCharts(posts, items) {
        const days = [];
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = this.getLocalDateStr(d);
            const displayLabel = i === 0 ? 'Today' : `${monthNames[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}`;
            days.push({ dateStr, displayLabel });
        }
        const labels = days.map(d => d.displayLabel);
        const forumData = days.map(d => (posts || []).filter(p => p.created_at && p.created_at.startsWith(d.dateStr)).length);
        const total7DayPosts = forumData.reduce((a, b) => a + b, 0);
        const lostData = days.map(d => (items || []).filter(i => {
            const itemDate = i.date_reported || (i.created_at ? i.created_at.split(' ')[0] : '');
            return itemDate === d.dateStr && i.item_type === 'Lost';
        }).length);
        const foundData = days.map(d => (items || []).filter(i => {
            const itemDate = i.date_reported || (i.created_at ? i.created_at.split(' ')[0] : '');
            return itemDate === d.dateStr && i.item_type === 'Found';
        }).length);
        this.renderChartsFromData(labels, forumData, lostData, foundData, total7DayPosts);
    },

    async viewAllLogs() {
        const mainView = document.getElementById('dashboard-main-view');
        const logsView = document.getElementById('dashboard-logs-view');
        if (mainView) mainView.style.display = 'none';
        if (logsView) logsView.style.display = 'block';

        try {
            const res = await API.get('/api/activity-logs');
            this.allLogs = (res && res.logs) || [];
        } catch (e) {
            if (!this.allLogs) this.allLogs = [];
        }

        this.allLogsPage = 1;
        this.filterAllLogs();
    },

    backToDashboard() {
        const mainView = document.getElementById('dashboard-main-view');
        const logsView = document.getElementById('dashboard-logs-view');
        if (mainView) mainView.style.display = 'block';
        if (logsView) logsView.style.display = 'none';
    },

    toggleSort(col) {
        if (this.sortCol === col) {
            this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortCol = col;
            this.sortDir = 'asc';
        }
        document.querySelectorAll('.dash-sort-icon').forEach(el => {
            el.classList.remove('sorted-active', 'sort-asc', 'sort-desc');
            if (el.parentElement) el.parentElement.classList.remove('sorted-active');
        });
        const activeEl = document.getElementById(`dash-sort-${col}`);
        if (activeEl) {
            activeEl.classList.add('sorted-active', this.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
            if (activeEl.parentElement) activeEl.parentElement.classList.add('sorted-active');
        }
        this.allLogsPage = 1;
        this.filterAllLogs();
    },

    clearAllLogFilters() {
        const searchInput = document.getElementById('log-search-input');
        const startDateInput = document.getElementById('log-start-date-filter');
        const endDateInput = document.getElementById('log-end-date-filter');
        const legacyDateInput = document.getElementById('log-date-filter');
        const roleInput = document.getElementById('log-role-filter');
        if (searchInput) searchInput.value = '';
        if (startDateInput) startDateInput.value = '';
        if (endDateInput) endDateInput.value = '';
        if (legacyDateInput) legacyDateInput.value = '';
        if (roleInput) roleInput.value = '';
        this.allLogsPage = 1;
        this.filterAllLogs();
    },

    filterAllLogs(keepPage = false) {
        const search = (document.getElementById('log-search-input')?.value || '').toLowerCase().trim();
        const startDate = document.getElementById('log-start-date-filter')?.value || '';
        const endDate = document.getElementById('log-end-date-filter')?.value || '';
        const singleDate = document.getElementById('log-date-filter')?.value || '';
        const roleFilter = document.getElementById('log-role-filter')?.value || '';

        const filtered = this.allLogs.filter(log => {
            const rawId = String(log.log_id || log.id || '').toLowerCase();
            const formattedId = DashboardModule.formatLogId(log.log_id || log.id).toLowerCase();
            const desc = (log.description || '').toLowerCase();
            const admin = (log.admin_name || '').toLowerCase();
            const action = (log.action_type || '').toLowerCase();
            const matchesSearch = !search ||
                rawId.includes(search) ||
                formattedId.includes(search) ||
                desc.includes(search) ||
                admin.includes(search) ||
                action.includes(search);

            const logDate = log.created_at ? log.created_at.split(' ')[0] : '';
            let matchesDate = true;
            if (startDate || endDate) {
                const afterStart = !startDate || (logDate && logDate >= startDate);
                const beforeEnd = !endDate || (logDate && logDate <= endDate);
                matchesDate = afterStart && beforeEnd;
            } else if (singleDate) {
                matchesDate = logDate === singleDate;
            }

            const logRole = log.admin_role || (admin.includes('super') ? 'Super Admin' : 'Admin');
            const matchesRole = !roleFilter || logRole === roleFilter;

            return matchesSearch && matchesDate && matchesRole;
        });

        if (this.sortCol) {
            const col = this.sortCol;
            const dir = this.sortDir === 'asc' ? 1 : -1;
            filtered.sort((a, b) => {
                let av = a[col] != null ? a[col] : '';
                let bv = b[col] != null ? b[col] : '';
                if (typeof av === 'string') av = av.toLowerCase();
                if (typeof bv === 'string') bv = bv.toLowerCase();
                return av < bv ? -dir : av > bv ? dir : 0;
            });
        }

        const tbody = document.getElementById('all-logs-table-body');
        const paginationContainer = document.getElementById('all-logs-pagination');
        const totalBadge = document.getElementById('all-logs-total-badge');
        if (totalBadge) totalBadge.textContent = `${filtered.length} of ${this.allLogs.length} Records`;

        if (!tbody) return;

        if (filtered.length === 0) {
            this.allLogsPage = 1;
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--text-muted); padding: 32px 16px;">No activity logs found matching the selected filters.</td></tr>`;
            if (paginationContainer) paginationContainer.innerHTML = '';
            return;
        }

        const totalPages = Math.max(1, Math.ceil(filtered.length / this.pageSize));
        if (!keepPage && this.allLogsPage > totalPages) {
            this.allLogsPage = 1;
        }
        this.allLogsPage = Math.max(1, Math.min(this.allLogsPage || 1, totalPages));
        const startIdx = (this.allLogsPage - 1) * this.pageSize;
        const pageLogs = filtered.slice(startIdx, startIdx + this.pageSize);

        tbody.innerHTML = pageLogs.map(log => {
            const role = log.admin_role || (log.admin_name && log.admin_name.toLowerCase().includes('super') ? 'Super Admin' : 'Admin');
            const roleClass = role.toLowerCase().replace(/\s+/g, '-');
            const logId = DashboardModule.formatLogId(log.log_id || log.id);
            return `
                <tr>
                    <td><strong>${escapeHtml(logId)}</strong></td>
                    <td style="font-size: 0.78rem; color: var(--text-muted); white-space: nowrap;">${escapeHtml(log.created_at || 'N/A')}</td>
                    <td><strong style="color: var(--text-primary);">${escapeHtml(log.admin_name)}</strong></td>
                    <td style="text-align: center;"><span class="user-role-badge role-${roleClass}">${escapeHtml(role)}</span></td>
                    <td style="text-align: center;"><span class="badge badge-active">${escapeHtml(log.action_type)}</span></td>
                    <td style="font-size: 0.84rem; color: var(--text-secondary);">${escapeHtml(log.description)}</td>
                </tr>
            `;
        }).join('');

        if (paginationContainer) {
            paginationContainer.innerHTML = this._buildPaginationHtml(
                filtered.length,
                this.allLogsPage,
                this.pageSize,
                'DashboardModule.goToAllLogsPage'
            );
        }
    }
};
