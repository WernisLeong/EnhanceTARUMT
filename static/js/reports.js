const ReportsModule = {
    switchReportTab(tabName) {
        const lfTab = document.getElementById('report-tab-lostfound-view');
        const repTab = document.getElementById('report-tab-replacement-view');
        const logsTab = document.getElementById('report-tab-logs-view');

        const btnLf = document.getElementById('btn-report-tab-lf');
        const btnRep = document.getElementById('btn-report-tab-rep');
        const btnLogs = document.getElementById('btn-report-tab-logs');

        if (lfTab) lfTab.style.display = tabName === 'lostfound' ? 'block' : 'none';
        if (repTab) repTab.style.display = tabName === 'replacement' ? 'block' : 'none';
        if (logsTab) logsTab.style.display = tabName === 'logs' ? 'block' : 'none';

        if (btnLf) btnLf.className = tabName === 'lostfound' ? 'btn btn-primary active' : 'btn btn-secondary';
        if (btnRep) btnRep.className = tabName === 'replacement' ? 'btn btn-primary active' : 'btn btn-secondary';
        if (btnLogs) btnLogs.className = tabName === 'logs' ? 'btn btn-primary active' : 'btn btn-secondary';
    },

    async _checkCountThenExport(countUrl, pdfUrl, reportLabel) {
        try {
            const resp = await fetch(countUrl);
            const data = await resp.json();
            const count = data.count ?? 0;
            if (count === 0) {
                showToast(`No records found for the selected filters. Cannot generate ${reportLabel}.`, 'warning');
                return;
            }
            showToast(`Generating ${reportLabel} (${count} record${count !== 1 ? 's' : ''})...`, 'info');
            window.open(pdfUrl, '_blank');
        } catch (err) {
            showToast(`Failed to verify report data: ${err.message}`, 'error');
        }
    },

    async exportLostFoundPDF(customStartDate, customEndDate, customType, customStatus) {
        const startDate = customStartDate !== undefined ? customStartDate : (document.getElementById('rpt-lf-start-date')?.value || '');
        const endDate = customEndDate !== undefined ? customEndDate : (document.getElementById('rpt-lf-end-date')?.value || '');
        const type = customType !== undefined ? customType : (document.getElementById('rpt-lf-type')?.value || '');
        const status = customStatus !== undefined ? customStatus : (document.getElementById('rpt-lf-status')?.value || '');
        const category = document.getElementById('rpt-lf-category')?.value || '';

        const params = new URLSearchParams();
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        if (type) params.append('item_type', type);
        if (status) params.append('status', status);
        if (category) params.append('category', category);

        const qs = params.toString();
        await this._checkCountThenExport(
            `/api/reports/lost-found/count${qs ? '?' + qs : ''}`,
            `/api/reports/lost-found/pdf${qs ? '?' + qs : ''}`,
            'Lost & Found PDF Report'
        );
    },

    async exportReplacementPDF(customStartDate, customEndDate, customStatus) {
        const startDate = customStartDate !== undefined ? customStartDate : (document.getElementById('rpt-rep-start-date')?.value || '');
        const endDate = customEndDate !== undefined ? customEndDate : (document.getElementById('rpt-rep-end-date')?.value || '');
        const status = customStatus !== undefined ? customStatus : (document.getElementById('rpt-rep-status')?.value || '');
        const search = document.getElementById('rpt-rep-search')?.value || '';

        const params = new URLSearchParams();
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        if (status) params.append('status', status);
        if (search) params.append('search', search);

        const qs = params.toString();
        await this._checkCountThenExport(
            `/api/reports/replacement-class/count${qs ? '?' + qs : ''}`,
            `/api/reports/replacement-class/pdf${qs ? '?' + qs : ''}`,
            'Replacement Class Request PDF Report'
        );
    },

    async exportActivityLogsPDF() {
        const startDate = document.getElementById('rpt-logs-start-date')?.value || '';
        const endDate = document.getElementById('rpt-logs-end-date')?.value || '';
        const role = document.getElementById('rpt-logs-role')?.value || '';
        const admin_name = document.getElementById('rpt-logs-admin')?.value || '';
        const action_type = document.getElementById('rpt-logs-action')?.value || '';
        const search = document.getElementById('rpt-logs-search')?.value || '';

        const params = new URLSearchParams();
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        if (role) params.append('role', role);
        if (admin_name) params.append('admin_name', admin_name);
        if (action_type) params.append('action_type', action_type);
        if (search) params.append('search', search);

        const qs = params.toString();
        await this._checkCountThenExport(
            `/api/reports/activity-logs/count${qs ? '?' + qs : ''}`,
            `/api/reports/activity-logs/pdf${qs ? '?' + qs : ''}`,
            'Activity Logs Audit PDF Report'
        );
    }
};
