/**
 * TAR UMT Admin Portal - Student Leave Application Management Module
 * Enables Administrators and Super Administrators to review, approve, and reject
 * student leave applications with full cloud and database synchronization.
 */

const LeaveModule = {
    allApplications: [],
    currentAppId: null,
    sortCol: null,
    sortDir: 'asc',

    _loadingPromise: null,

    async loadApplications(forceRefresh = false) {
        if (this._loadingPromise && !forceRefresh) return this._loadingPromise;
        if (forceRefresh) this._loadingPromise = null;
        this._loadingPromise = (async () => {
            try {
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                const res = await API.get('/api/leave');
                if (res && res.success) {
                    this.allApplications = res.applications || [];
                    this.filterApplications();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                }
            } catch (err) {
                console.error('[LeaveModule] Failed to load applications:', err);
                if (typeof showToast === 'function') {
                    showToast(err.message || 'Failed to load leave applications', 'error');
                }
            } finally {
                this._loadingPromise = null;
            }
        })();
        return this._loadingPromise;
    },

    _getTodayStr() {
        // Returns today's date in MYT (UTC+8) as YYYY-MM-DD
        const now = new Date();
        const myt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
        return myt.toISOString().slice(0, 10);
    },

    updateStats() {
        const todayStr = this._getTodayStr();
        const apps = this.allApplications;
        // Today's total (not all-time)
        const total = apps.filter(a => (a.created_at || '').startsWith(todayStr)).length;
        // Pending stays ALL-TIME (not today only)
        const pending = apps.filter(a => (a.status || '').toLowerCase() === 'pending').length;
        // Today's approved/rejected
        const approved = apps.filter(a => (a.status || '').toLowerCase() === 'approved' && (a.created_at || '').startsWith(todayStr)).length;
        const rejected = apps.filter(a => (a.status || '').toLowerCase() === 'rejected' && (a.created_at || '').startsWith(todayStr)).length;

        const totalEl = document.getElementById('leave-kpi-total');
        const pendingEl = document.getElementById('leave-kpi-pending');
        const approvedEl = document.getElementById('leave-kpi-approved');
        const rejectedEl = document.getElementById('leave-kpi-rejected');

        if (totalEl) totalEl.textContent = total;
        if (pendingEl) pendingEl.textContent = pending;
        if (approvedEl) approvedEl.textContent = approved;
        if (rejectedEl) rejectedEl.textContent = rejected;
    },

    calculateDays(startDate, endDate) {
        if (!startDate || !endDate) return 1;
        try {
            const s = new Date(startDate);
            const e = new Date(endDate);
            const diffTime = Math.abs(e - s);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
            return diffDays > 0 ? diffDays : 1;
        } catch (err) {
            return 1;
        }
    },

    renderTable(applications) {
        const tbody = document.getElementById('leave-table-body');
        if (!tbody) return;

        if (!applications || applications.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 30px; color: var(--text-muted);">No student leave applications found.</td></tr>`;
            return;
        }

        tbody.innerHTML = applications.map(app => {
            const appId = String(app.application_id || app.id || '');
            const days = this.calculateDays(app.start_date, app.end_date);
            const statusLower = (app.status || 'pending').toLowerCase();
            const badgeClass = statusLower === 'approved'
                ? 'badge-approved'
                : (statusLower === 'rejected'
                    ? 'badge-rejected'
                    : ((statusLower === 'cancelled' || statusLower === 'canceled') ? 'badge-cancelled' : 'badge-pending'));

            const hasDoc = !!(app.document_data || app.supporting_document);
            const docBadge = hasDoc 
                ? `<span class="badge" style="background: rgba(6, 182, 212, 0.15); color: var(--accent-cyan); border: 1px solid rgba(6, 182, 212, 0.3); font-size: 0.72rem; cursor: pointer;" onclick="event.stopPropagation(); LeaveModule.openReviewModal('${appId}')" title="Click to view attachment">📎 Attachment</span>`
                : `<span style="font-size: 0.75rem; color: var(--text-muted); opacity: 0.7;">None</span>`;

            let idDisplayHtml = `<strong style="font-family: monospace; font-size: 0.8rem; color: var(--text-primary); word-break: break-all;">${appId}</strong>`;
            const idMatch = appId.match(/^(LEAVE_[^_]+)_(.+)$/);
            if (idMatch) {
                idDisplayHtml = `
                    <div title="${appId}" style="line-height: 1.35;">
                        <div style="font-family: monospace; font-weight: 700; font-size: 0.8rem; color: var(--text-primary);">${idMatch[1]}</div>
                        <div style="font-family: monospace; font-size: 0.71rem; color: var(--text-muted);">${idMatch[2]}</div>
                    </div>`;
            }

            return `
                <tr>
                    <td>${idDisplayHtml}</td>
                    <td>
                        <div style="font-weight: 600; color: var(--text-primary); font-size: 0.86rem; line-height: 1.35;">${escapeHtml(app.student_name || 'N/A')}</div>
                        <div style="font-size: 0.74rem; color: var(--text-muted); font-family: monospace; line-height: 1.35;">${escapeHtml(app.student_id || '')}</div>
                    </td>
                    <td style="text-align: center;">
                        <span class="badge" style="background: rgba(99, 102, 241, 0.15); color: #a5b4fc; border: 1px solid rgba(99, 102, 241, 0.25); font-size: 0.72rem; padding: 4px 10px; height: auto; min-height: 24px; white-space: normal; line-height: 1.25;">
                            ${escapeHtml(app.reason_category || 'Medical')}
                        </span>
                    </td>
                    <td>
                        <div style="font-size: 0.8rem; font-weight: 500; line-height: 1.35;">${escapeHtml(app.start_date)} <span style="color: var(--text-muted); font-size: 0.73rem;">to</span> ${escapeHtml(app.end_date)}</div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); line-height: 1.35;">${days} ${days === 1 ? 'day' : 'days'}</div>
                    </td>
                    <td>
                        <div style="max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 0.81rem; color: var(--text-secondary);" title="${escapeHtml(app.reason || '')}">
                            ${escapeHtml(app.reason || 'N/A')}
                        </div>
                    </td>
                    <td style="text-align: center;">${docBadge}</td>
                    <td style="text-align: center;"><span class="badge ${badgeClass}">${app.status || 'Pending'}</span></td>
                    <td style="text-align: center;">
                        <button type="button" class="btn btn-secondary" onclick="LeaveModule.openReviewModal('${appId}')" style="padding: 5px 12px; font-size: 0.76rem; font-weight: 600; border-radius: 7px;">
                            Review
                        </button>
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
        document.querySelectorAll('.leave-sort-icon').forEach(el => {
            el.classList.remove('sorted-active', 'sort-asc', 'sort-desc');
            if (el.parentElement) el.parentElement.classList.remove('sorted-active');
        });
        const activeEl = document.getElementById(`leave-sort-${col}`);
        if (activeEl) {
            activeEl.classList.add('sorted-active', this.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
            if (activeEl.parentElement) activeEl.parentElement.classList.add('sorted-active');
        }
        this.filterApplications();
    },

    filterApplications() {
        const search = (document.getElementById('leave-search-input')?.value || '').trim().toLowerCase();
        const statusFilter = (document.getElementById('leave-status-filter')?.value || '').trim().toLowerCase();
        const categoryFilter = (document.getElementById('leave-category-filter')?.value || '').trim().toLowerCase();

        const filtered = this.allApplications.filter(app => {
            const rawId = String(app.application_id || app.id || '').toLowerCase();
            const studentName = String(app.student_name || '').toLowerCase();
            const studentId = String(app.student_id || '').toLowerCase();
            const reason = String(app.reason || '').toLowerCase();
            const category = String(app.reason_category || '').toLowerCase();
            const status = String(app.status || '').toLowerCase();

            const matchesSearch = !search ||
                rawId.includes(search) ||
                studentName.includes(search) ||
                studentId.includes(search) ||
                reason.includes(search);

            const matchesStatus = !statusFilter || status === statusFilter;
            const matchesCategory = !categoryFilter || category.includes(categoryFilter);

            return matchesSearch && matchesStatus && matchesCategory;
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

        this.renderTable(filtered);
    },

    clearFilters() {
        const s = document.getElementById('leave-search-input');
        const st = document.getElementById('leave-status-filter');
        const c = document.getElementById('leave-category-filter');
        if (s) s.value = '';
        if (st) st.value = '';
        if (c) c.value = '';
        this.filterApplications();
    },

    openReviewModal(applicationId) {
        const app = this.allApplications.find(a => String(a.application_id || a.id) === String(applicationId));
        if (!app) return;

        this.currentAppId = app.application_id || app.id;

        document.getElementById('leave-modal-app-id').textContent = this.currentAppId;
        document.getElementById('leave-detail-student').textContent = `${app.student_name || 'N/A'} (${app.student_id || 'N/A'})`;
        document.getElementById('leave-detail-category').textContent = app.reason_category || 'Medical';
        
        const days = this.calculateDays(app.start_date, app.end_date);
        document.getElementById('leave-detail-dates').textContent = `${app.start_date} to ${app.end_date} (${days} ${days === 1 ? 'day' : 'days'})`;
        document.getElementById('leave-detail-reason').textContent = app.reason || 'None provided';
        document.getElementById('leave-detail-submitted').textContent = app.created_at || 'N/A';

        // Status badge in modal
        const statusEl = document.getElementById('leave-detail-status-badge');
        const statusLower = (app.status || 'pending').toLowerCase();
        if (statusEl) {
            const modalBadgeClass = statusLower === 'approved'
                ? 'badge-approved'
                : (statusLower === 'rejected'
                    ? 'badge-rejected'
                    : ((statusLower === 'cancelled' || statusLower === 'canceled') ? 'badge-cancelled' : 'badge-pending'));
            statusEl.className = `badge ${modalBadgeClass}`;
            statusEl.textContent = app.status || 'Pending';
        }

        // Supporting Document Section
        const docContainer = document.getElementById('leave-detail-doc-container');
        if (docContainer) {
            const hasDocument = !!(app.document_data || app.supporting_document);
            if (hasDocument) {
                const docUrl = `/api/leave/${encodeURIComponent(this.currentAppId)}/document`;
                const filename = app.supporting_document || 'supporting_document.jpg';
                const isPdf = filename.toLowerCase().endsWith('.pdf') || 
                              (app.document_data && String(app.document_data).startsWith('JVBERi'));

                if (isPdf) {
                    docContainer.innerHTML = `
                        <div style="display:flex; align-items:center; justify-content:space-between; margin-top:6px; padding: 10px 14px; background: rgba(34, 211, 238, 0.05); border: 1px solid rgba(34, 211, 238, 0.25); border-radius: 8px;">
                            <div style="display:flex; align-items:center; gap:10px;">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: #f87171;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                                <div>
                                    <div style="font-size: 0.84rem; font-weight: 600; color: var(--text-primary); font-family: monospace;">${filename}</div>
                                    <div style="font-size: 0.72rem; color: var(--text-muted);">PDF Document Attached</div>
                                </div>
                            </div>
                            <a href="${docUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding: 6px 12px; font-size: 0.78rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; border-color: rgba(34, 211, 238, 0.45); color: var(--accent-cyan); background: rgba(34, 211, 238, 0.08);">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                                <span>View / Open PDF</span>
                            </a>
                        </div>
                    `;
                } else {
                    docContainer.innerHTML = `
                        <div style="margin-top: 6px;">
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                                <span style="font-size: 0.78rem; color: var(--accent-cyan); font-family: monospace; display: flex; align-items: center; gap: 5px;">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                                    <span>${filename}</span>
                                </span>
                                <a href="${docUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding: 4px 10px; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 5px; text-decoration: none; border-color: rgba(34, 211, 238, 0.4); color: var(--accent-cyan);">
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                                    <span>View Full Document</span>
                                </a>
                            </div>
                            <div style="position: relative; border-radius: 8px; overflow: hidden; border: 1px solid var(--border-glass); background: rgba(0,0,0,0.25); text-align: center; padding: 6px;">
                                <a href="${docUrl}" target="_blank" title="Click to view full image in new tab">
                                    <img src="${docUrl}" alt="Supporting Document" style="max-height: 240px; width: auto; max-width: 100%; object-fit: contain; border-radius: 6px; cursor: pointer; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.3); transition: transform 0.2s ease;" onmouseover="this.style.transform='scale(1.015)'" onmouseout="this.style.transform='scale(1)'" />
                                </a>
                            </div>
                            <div style="margin-top: 5px; font-size: 0.72rem; color: var(--text-muted); text-align: center;">
                                Click image to inspect full high-resolution document in new window
                            </div>
                        </div>
                    `;
                }
            } else {
                docContainer.innerHTML = `<span style="font-size: 0.8rem; color: var(--text-muted);">No supporting document submitted</span>`;
            }
        }

        // Remarks input
        const remarksInput = document.getElementById('leave-review-remarks');
        if (remarksInput) {
            remarksInput.value = app.admin_remarks || '';
            // Make read-only for finalized applications
            if (statusLower !== 'pending') {
                remarksInput.readOnly = true;
                remarksInput.style.opacity = '0.7';
                remarksInput.style.cursor = 'not-allowed';
            } else {
                remarksInput.readOnly = false;
                remarksInput.style.opacity = '';
                remarksInput.style.cursor = '';
            }
        }

        // Actions visibility — show pending buttons only for Pending status
        const pendingActions = document.getElementById('leave-pending-actions');
        const finalizedActions = document.getElementById('leave-finalized-actions');
        const btnApprove = document.getElementById('btn-leave-approve');
        const btnReject = document.getElementById('btn-leave-reject');

        if (statusLower === 'pending') {
            if (pendingActions) pendingActions.style.display = 'flex';
            if (finalizedActions) finalizedActions.style.display = 'none';
            if (btnApprove) btnApprove.style.display = 'inline-flex';
            if (btnReject) btnReject.style.display = 'inline-flex';
        } else {
            // Already Approved/Rejected — read-only view
            if (pendingActions) pendingActions.style.display = 'none';
            if (finalizedActions) finalizedActions.style.display = 'flex';
            if (btnApprove) btnApprove.style.display = 'none';
            if (btnReject) btnReject.style.display = 'none';
        }

        const modal = document.getElementById('leave-review-modal');
        if (modal) modal.classList.add('active');
    },

    closeModal() {
        const modal = document.getElementById('leave-review-modal');
        if (modal) modal.classList.remove('active');
        this.currentAppId = null;
    },

    async submitReview(status) {
        if (!this.currentAppId) return;

        const remarks = (document.getElementById('leave-review-remarks')?.value || '').trim();
        const btnApprove = document.getElementById('btn-leave-approve');
        const btnReject = document.getElementById('btn-leave-reject');

        if (btnApprove) btnApprove.disabled = true;
        if (btnReject) btnReject.disabled = true;

        try {
            // Mark self action in window to avoid redundant self-notification
            if (typeof window.markSelfAction === 'function') {
                window.markSelfAction(this.currentAppId);
            }

            const res = await API.post(`/api/leave/${encodeURIComponent(this.currentAppId)}/review`, {
                status: status,
                admin_remarks: remarks
            });

            if (res && res.success) {
                if (typeof showToast === 'function') {
                    showToast(`Leave application #${this.currentAppId} has been ${status}.`, 'success');
                }
                // Immediate in-place update for current Admin (zero flicker, preserve scroll & filters)
                const app = this.allApplications.find(a => (a.application_id || a.id) === this.currentAppId);
                if (app) {
                    app.status = status;
                    if (remarks) app.admin_remarks = remarks;
                }
                this.closeModal();
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                this.filterApplications();
                this.updateStats();
                window.scrollTo({ top: scrollY, behavior: 'instant' });
            } else {
                throw new Error(res.message || 'Failed to submit review');
            }
        } catch (err) {
            console.error('[LeaveModule] submitReview error:', err);
            if (typeof showToast === 'function') {
                showToast(err.message || 'Failed to review leave application', 'error');
            }
            // Close modal & refresh latest status (e.g. if student cancelled or another admin already reviewed it)
            this.closeModal();
            this.loadApplications(true);
        } finally {
            if (btnApprove) btnApprove.disabled = false;
            if (btnReject) btnReject.disabled = false;
        }
    }
};

window.LeaveModule = LeaveModule;
