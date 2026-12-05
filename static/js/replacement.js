const ReplacementModule = {
    allRequests: [],
    sortCol: null,
    sortDir: 'asc',

    formatReqId(id) {
        const sid = String(id || '').trim();
        if (sid.startsWith('REQ')) return sid;
        return 'REQ' + sid.padStart(7, '0');
    },

    _loadingPromise: null,

    async loadRequests(forceRefresh = false) {
        if (this._loadingPromise && !forceRefresh) return this._loadingPromise;
        if (forceRefresh) this._loadingPromise = null;
        this._loadingPromise = (async () => {
            try {
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                const data = await API.get('/api/replacement-class/requests');
                if (data.success) {
                    this.allRequests = data.requests || [];
                    this.filterRequests();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                }
            } catch (err) {
                showToast(err.message || 'Failed to load replacement class requests', 'error');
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
        const reqs = this.allRequests || [];
        const todayStr = this._getTodayStr();
        // Today's total
        const total = reqs.filter(r => (r.created_at || '').startsWith(todayStr)).length;
        // Pending stays ALL-TIME
        const pending = reqs.filter(r => r.status === 'Pending').length;
        // Today's approved/rejected
        const approved = reqs.filter(r => r.status === 'Approved' && (r.created_at || '').startsWith(todayStr)).length;
        const rejected = reqs.filter(r => r.status === 'Rejected' && (r.created_at || '').startsWith(todayStr)).length;
        const el = id => document.getElementById(id);
        if (el('rep-kpi-total')) el('rep-kpi-total').textContent = total;
        if (el('rep-kpi-pending')) el('rep-kpi-pending').textContent = pending;
        if (el('rep-kpi-approved')) el('rep-kpi-approved').textContent = approved;
        if (el('rep-kpi-rejected')) el('rep-kpi-rejected').textContent = rejected;
    },

    isExpired(req) {
        if (!req || !req.replacement_date) return false;
        const propDate = String(req.replacement_date).trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(propDate)) return false;
        const now = new Date();
        const myt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
        const todayStr = myt.toISOString().slice(0, 10);
        if (propDate < todayStr) return true;
        if (propDate === todayStr && req.replacement_time) {
            const parts = String(req.replacement_time).split(/[-–—]|\bto\b/i);
            const endPart = (parts.length >= 2 ? parts[1] : parts[0]).trim().toUpperCase();
            const m = endPart.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/);
            if (m) {
                let hr = parseInt(m[1], 10);
                const mn = parseInt(m[2] || '0', 10);
                if (m[3] === 'PM' && hr < 12) hr += 12;
                if (m[3] === 'AM' && hr === 12) hr = 0;
                const endMin = hr * 60 + mn;
                const nowMin = myt.getUTCHours() * 60 + myt.getUTCMinutes();
                if (nowMin >= endMin) return true;
            }
        }
        return false;
    },

    renderRequestsTable(requests) {
        const tbody = document.getElementById('replacement-table-body');
        if (!tbody) return;

        if (requests.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color: var(--text-muted);">No replacement class requests found.</td></tr>`;
            return;
        }

        tbody.innerHTML = requests.map(r => {
            const reqId = r.request_id || r.id;
            const expiredPending = String(r.status || '').toLowerCase() === 'pending' && this.isExpired(r);
            const statusHtml = expiredPending
                ? `<span class="badge" style="background: rgba(100, 116, 139, 0.22); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.4);">Expired</span>`
                : `<span class="badge badge-${r.status.toLowerCase().replace(' ', '-')}">${r.status}</span>`;
            return `
            <tr>
                <td><strong style="font-family: monospace;">${ReplacementModule.formatReqId(reqId)}</strong></td>
                <td>
                    <div style="font-weight: 600;">${escapeHtml(r.course_code)}: ${escapeHtml(r.course_name)}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">By ${escapeHtml(r.staff_name)}</div>
                </td>
                <td>${escapeHtml(r.original_date)} (${escapeHtml(r.original_time)})</td>
                <td><strong style="color: var(--accent-cyan);">${escapeHtml(r.replacement_date)}</strong> (${escapeHtml(r.replacement_time)})</td>
                <td>${escapeHtml(r.venue)}</td>
                <td>${statusHtml}</td>
                <td style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(r.reviewed_by)}</td>
                <td>
                    <button class="btn btn-secondary" onclick="ReplacementModule.openReviewModal('${reqId}')">Review</button>
                </td>
            </tr>
        `}).join('');
    },

    toggleSort(col) {
        if (this.sortCol === col) {
            this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortCol = col;
            this.sortDir = 'asc';
        }
        document.querySelectorAll('.rep-sort-icon').forEach(el => {
            el.classList.remove('sorted-active', 'sort-asc', 'sort-desc');
            if (el.parentElement) el.parentElement.classList.remove('sorted-active');
        });
        const activeEl = document.getElementById(`rep-sort-${col}`);
        if (activeEl) {
            activeEl.classList.add('sorted-active', this.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
            if (activeEl.parentElement) activeEl.parentElement.classList.add('sorted-active');
        }
        this.filterRequests();
    },

    filterRequests() {
        const search = (document.getElementById('replacement-search-input')?.value || '').toLowerCase();
        const statusFilter = document.getElementById('replacement-status-filter')?.value || '';

        const filtered = this.allRequests.filter(r => {
            const rawId = String(r.request_id || r.id || '').toLowerCase();
            const formattedReqId = ReplacementModule.formatReqId(r.request_id || r.id).toLowerCase();
            const matchesSearch = !search ||
                rawId.includes(search) ||
                formattedReqId.includes(search) ||
                (r.course_code && r.course_code.toLowerCase().includes(search)) ||
                (r.course_name && r.course_name.toLowerCase().includes(search)) ||
                (r.staff_name && r.staff_name.toLowerCase().includes(search)) ||
                (r.venue && r.venue.toLowerCase().includes(search));
            const matchesStatus = !statusFilter || (r.status || '').toLowerCase() === statusFilter.toLowerCase();
            return matchesSearch && matchesStatus;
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
        } else {
            // Default: sort by Request ID descending (newest ID on top)
            filtered.sort((a, b) => {
                const av = ReplacementModule.formatReqId(a.request_id || a.id).toLowerCase();
                const bv = ReplacementModule.formatReqId(b.request_id || b.id).toLowerCase();
                return bv.localeCompare(av, undefined, { numeric: true });
            });
        }

        this.renderRequestsTable(filtered);
    },

    clearFilters() {
        const s = document.getElementById('replacement-search-input');
        const st = document.getElementById('replacement-status-filter');
        if (s) s.value = '';
        if (st) st.value = '';
        this.filterRequests();
    },

    hideConflictAlert() {
        const alertBox = document.getElementById('replacement-conflict-alert');
        if (alertBox) {
            alertBox.style.display = 'none';
        }
        const detailsEl = document.getElementById('conflict-alert-details');
        if (detailsEl) {
            detailsEl.innerHTML = '';
            detailsEl.style.display = 'none';
        }
        const approveBtn = document.getElementById('btn-approve-replacement');
        if (approveBtn) {
            approveBtn.style.display = '';
        }
    },

    showConflictAlert(conflict, message) {
        const alertBox = document.getElementById('replacement-conflict-alert');
        const msgEl = document.getElementById('conflict-alert-message');
        const detailsEl = document.getElementById('conflict-alert-details');
        if (!alertBox || !msgEl) return;

        msgEl.textContent = message || (conflict && conflict.message) || 'Classroom schedule conflict detected.';

        if (conflict && detailsEl) {
            const isTimetable = conflict.conflict_type === 'TIMETABLE_SLOT';
            detailsEl.innerHTML = `
                ${isTimetable ? '<div><strong>Clash Type:</strong> Recurring Timetable Class</div>' : ''}
                <div><strong>Conflicting Course:</strong> ${conflict.course_code || ''} ${conflict.course_name ? '- ' + conflict.course_name : ''}</div>
                <div><strong>Classroom / Venue:</strong> ${conflict.venue || ''}</div>
                <div><strong>Occupied Time:</strong> ${conflict.time_slot || ''} (${conflict.day_of_week ? conflict.day_of_week + ', ' : ''}${conflict.date || ''})</div>
                <div><strong>Lecturer:</strong> ${conflict.staff_name || 'Assigned Lecturer'}</div>
                ${isTimetable && conflict.class_group ? `<div><strong>Class Group / Type:</strong> ${conflict.class_group} (${conflict.class_type || 'Lecture'})</div>` : ''}
            `;
            detailsEl.style.display = 'block';
        }

        alertBox.style.display = 'block';

        // When a conflict is detected, only provide the Reject option (strictly hide Approve button)
        const approveBtn = document.getElementById('btn-approve-replacement');
        if (approveBtn) {
            approveBtn.style.setProperty('display', 'none', 'important');
            approveBtn.disabled = true;
        }
    },

    openReviewModal(requestId) {
        const req = this.allRequests.find(r => String(r.request_id || r.id) === String(requestId));
        if (!req) return;

        const reqId = req.request_id || req.id;

        this.hideConflictAlert();

        const modalTitle = document.getElementById('replacement-modal-title');
        const remarksInput = document.getElementById('review-remarks');
        const pendingActions = document.getElementById('replacement-pending-actions');
        const finalizedActions = document.getElementById('replacement-finalized-actions');
        const statusBadge = document.getElementById('detail-status-badge');

        document.getElementById('review-request-id').value = reqId;
        document.getElementById('detail-staff-name').textContent = req.staff_name;
        document.getElementById('detail-course').textContent = `${req.course_code} - ${req.course_name}`;
        document.getElementById('detail-original').textContent = `${req.original_date} (${req.original_time})`;
        document.getElementById('detail-replacement').textContent = `${req.replacement_date} (${req.replacement_time})`;
        document.getElementById('detail-venue').textContent = req.venue;
        const weekEl = document.getElementById('detail-week');
        if (weekEl) {
            const w = (req.week_number !== null && req.week_number !== undefined && req.week_number !== '') 
                ? req.week_number 
                : ((req.week !== null && req.week !== undefined && req.week !== '') ? req.week : null);
            weekEl.textContent = w ? `Week ${w}` : 'N/A';
        }

        const docWrap = document.getElementById('detail-supporting-doc-wrap');
        const docContainer = document.getElementById('detail-supporting-doc-container') || document.getElementById('detail-supporting-doc');
        const docName = req.supporting_document || req.pdf_document || (req.document_url ? req.document_url.split('/').pop() : null);
        const hasDoc = !!(docName || req.document_data || req.document_url);

        if (docWrap && docContainer) {
            if (hasDoc) {
                const displayName = docName || 'Supporting Document';
                const docUrl = `/api/replacement-class/requests/${encodeURIComponent(reqId)}/document`;
                docContainer.innerHTML = `
                    <div style="display:inline-flex; align-items:center; gap:8px; margin-top:2px;">
                        <a href="${docUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding: 4px 12px; font-size: 0.82rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; border-color: rgba(34, 211, 238, 0.45); color: var(--accent-cyan); background: rgba(34, 211, 238, 0.08);">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                            <span>${displayName}</span>
                            <span style="font-size: 0.72rem; opacity: 0.75; margin-left: 2px;">(Click to View)</span>
                        </a>
                    </div>`;
            } else {
                docContainer.innerHTML = `<span style="color: var(--text-muted); font-style: italic;">None provided</span>`;
            }
            docWrap.style.display = 'block';
        }

        document.getElementById('detail-reason').textContent = req.reason;

        if (statusBadge) {
            statusBadge.textContent = req.status;
            statusBadge.className = `badge badge-${req.status.toLowerCase().replace(' ', '-')}`;
        }

        if (remarksInput) {
            remarksInput.value = req.remarks || '';
        }

        const btnApprove = document.getElementById('btn-approve-replacement');
        const btnReject = document.getElementById('btn-reject-replacement');
        const expiredAlert = document.getElementById('replacement-expired-alert');
        const expiredMsg = document.getElementById('expired-alert-message');
        if (expiredAlert) expiredAlert.style.display = 'none';

        const reqStatus = String(req.status || '').toLowerCase();
        const isExpiredPending = (reqStatus === 'pending') && this.isExpired(req);

        if (reqStatus === 'approved' || reqStatus === 'rejected' || reqStatus === 'cancelled') {
            // Read-Only Finalized View (No Approve/Reject buttons for Approved, Rejected, or Cancelled)
            if (modalTitle) modalTitle.textContent = `Replacement Request Details — ${ReplacementModule.formatReqId(reqId)} (${req.status})`;
            if (remarksInput) {
                remarksInput.readOnly = true;
                remarksInput.style.opacity = '0.75';
                remarksInput.style.cursor = 'not-allowed';
            }
            if (pendingActions) pendingActions.style.display = 'none';
            if (finalizedActions) finalizedActions.style.display = 'flex';
            if (btnApprove) btnApprove.style.display = 'none';
            if (btnReject) btnReject.style.display = 'none';
        } else if (isExpiredPending) {
            // Proposed replacement date/time has already passed -> Expired (No Approve/Reject buttons)
            if (modalTitle) modalTitle.textContent = `Replacement Request Details — ${ReplacementModule.formatReqId(reqId)} (Expired)`;
            if (statusBadge) {
                statusBadge.textContent = 'Expired';
                statusBadge.className = 'badge';
                statusBadge.style.cssText = 'background: rgba(100, 116, 139, 0.22); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.4);';
            }
            if (expiredAlert) {
                expiredAlert.style.display = 'block';
                if (expiredMsg) {
                    expiredMsg.textContent = `This request has expired because the proposed replacement schedule (${req.replacement_date}, ${req.replacement_time}) has already passed. Approve and Reject actions are no longer available.`;
                }
            }
            if (remarksInput) {
                remarksInput.readOnly = true;
                remarksInput.style.opacity = '0.75';
                remarksInput.style.cursor = 'not-allowed';
            }
            if (pendingActions) pendingActions.style.display = 'none';
            if (finalizedActions) finalizedActions.style.display = 'flex';
            if (btnApprove) btnApprove.style.display = 'none';
            if (btnReject) btnReject.style.display = 'none';
        } else {
            if (statusBadge) statusBadge.style.cssText = '';
            if (modalTitle) modalTitle.textContent = 'Review Replacement Class Request';
            if (remarksInput) {
                remarksInput.readOnly = false;
                remarksInput.style.opacity = '1';
                remarksInput.style.cursor = 'text';
            }
            if (pendingActions) pendingActions.style.display = 'flex';
            if (finalizedActions) finalizedActions.style.display = 'none';
            // Hide Approve button until conflict check confirms there is NO conflict
            if (btnApprove) {
                btnApprove.style.setProperty('display', 'none', 'important');
                btnApprove.disabled = true;
            }
            if (btnReject) btnReject.style.display = 'inline-flex';

            API.get(`/api/replacement-class/requests/${encodeURIComponent(reqId)}/conflict`).then(res => {
                // Ensure modal is still showing this same request
                const currentId = document.getElementById('review-request-id')?.value;
                if (String(currentId) !== String(reqId)) return;

                if (res && res.has_conflict && res.conflict) {
                    this.showConflictAlert(res.conflict, res.conflict.message);
                } else if (btnApprove) {
                    btnApprove.style.setProperty('display', 'inline-flex');
                    btnApprove.disabled = false;
                }
            }).catch(() => {
                const currentId = document.getElementById('review-request-id')?.value;
                if (String(currentId) === String(reqId) && btnApprove) {
                    btnApprove.style.setProperty('display', 'inline-flex');
                    btnApprove.disabled = false;
                }
            });
        }

        const modal = document.getElementById('replacement-review-modal');
        if (modal) modal.classList.add('active');
    },

    closeReviewModal() {
        const modal = document.getElementById('replacement-review-modal');
        if (modal) modal.classList.remove('active');
        this.hideConflictAlert();
    },

    async submitReview(status) {
        if (status === 'Approved') {
            const alertBox = document.getElementById('replacement-conflict-alert');
            if (alertBox && alertBox.style.display !== 'none') {
                showToast('Cannot approve request due to classroom schedule conflict. Only rejection is allowed.', 'error');
                return;
            }
        }

        const requestId = document.getElementById('review-request-id').value;
        const remarks = document.getElementById('review-remarks').value;

        if (window.markSelfAction && requestId) window.markSelfAction(requestId);

        try {
            const data = await API.patch(`/api/replacement-class/requests/${requestId}/review`, {
                status: status,
                remarks: remarks
            });

            if (data.success) {
                showToast(`Request marked as ${status}.`, 'success');
                this.hideConflictAlert();
                this.closeReviewModal();

                // Immediately update in-place for current Admin (zero flicker, preserve scroll & filters)
                const req = this.allRequests.find(r => String(r.request_id || r.id) === String(requestId));
                if (req) {
                    req.status = status;
                    if (remarks) req.remarks = remarks;
                }
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                this.filterRequests();
                this.updateStats();
                window.scrollTo({ top: scrollY, behavior: 'instant' });
            }
        } catch (err) {
            const conflict = err.data && err.data.conflict;
            if (conflict) {
                this.showConflictAlert(conflict, err.message);
            }
            showToast(err.message || 'Failed to update replacement request', 'error');
        }
    }
};
