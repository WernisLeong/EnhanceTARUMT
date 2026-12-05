const API = {
    async request(url, options = {}) {
        const defaultHeaders = {
            'Accept': 'application/json'
        };
        if (!(options.body instanceof FormData)) {
            defaultHeaders['Content-Type'] = 'application/json';
        }

        options.headers = { ...defaultHeaders, ...options.headers };
        if (options.body instanceof FormData) {
            delete options.headers['Content-Type'];
        }

        if (options.credentials === undefined) options.credentials = 'same-origin';
        if (!options.cache) options.cache = 'no-store';

        try {
            const response = await fetch(url, options);
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {

                if (response.status === 401) {
                    console.warn('[API] Session expired or unauthenticated.');
                    showAccessRevokedAndLogout('session_expired', data.message);
                    return;
                }

                if (response.status === 403) {
                    const errCode = data.error || '';
                    if (errCode === 'ACCOUNT_DEACTIVATED') {
                        console.warn('[API] Account deactivated — displaying error window before logout.');
                        showAccessRevokedAndLogout(errCode, data.message);
                        return;
                    }
                    // For standard permission restrictions (e.g. non-superadmin accessing superadmin feature),
                    // notify with toast once instead of forcefully logging out the administrator.
                    if (typeof showToast === 'function') {
                        showToast(data.message || 'Access restricted for your account role.', 'warning');
                    }
                    const err = new Error(data.message || 'Access restricted.');
                    err.data = data;
                    err.response = response;
                    err._toastShown = true;
                    throw err;
                }

                const err = new Error(data.message || `HTTP Error ${response.status}`);
                err.data = data;
                err.response = response;
                throw err;
            }

            return data;
        } catch (error) {
            console.error(`[API Error] ${options.method || 'GET'} ${url}:`, error.message);
            throw error;
        }
    },

    get(url) {
        return this.request(url, { method: 'GET' });
    },

    post(url, body) {
        return this.request(url, { method: 'POST', body: JSON.stringify(body) });
    },

    put(url, body) {
        return this.request(url, { method: 'PUT', body: JSON.stringify(body) });
    },

    patch(url, body) {
        return this.request(url, { method: 'PATCH', body: JSON.stringify(body) });
    },

    upload(url, formData) {
        return this.request(url, { method: 'POST', body: formData });
    }
};

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const normMsg = String(message || '').trim();
    const now = Date.now();
    if (normMsg && window._lastToastMsg === normMsg && (now - (window._lastToastTime || 0)) < 1800) {
        return;
    }
    window._lastToastMsg = normMsg;
    window._lastToastTime = now;
    container.style.zIndex = '99999';

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
        <span>${window.escapeHtml(message)}</span>
    `;

    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

function showConfirmModal(message, title = 'Confirm Action', confirmBtnText = 'Confirm') {
    return new Promise((resolve) => {
        const modal = document.getElementById('confirm-modal');
        const titleEl = document.getElementById('confirm-modal-title');
        const msgEl = document.getElementById('confirm-modal-message');
        const okBtn = document.getElementById('confirm-modal-ok-btn');
        const cancelBtn = document.getElementById('confirm-modal-cancel-btn');

        if (!modal) {
            resolve(confirm(message));
            return;
        }

        if (titleEl) titleEl.textContent = title;
        if (msgEl) msgEl.textContent = message;
        if (okBtn) okBtn.textContent = confirmBtnText;

        const handleOk = () => {
            cleanup();
            resolve(true);
        };

        const handleCancel = () => {
            cleanup();
            resolve(false);
        };

        const cleanup = () => {
            modal.classList.remove('active');
            okBtn.removeEventListener('click', handleOk);
            cancelBtn.removeEventListener('click', handleCancel);
        };

        okBtn.addEventListener('click', handleOk);
        cancelBtn.addEventListener('click', handleCancel);
        modal.classList.add('active');
    });
}

let isAccessRevocationModalShowing = false;

function showAccessRevokedAndLogout(reason) {
    if (isAccessRevocationModalShowing) return;
    isAccessRevocationModalShowing = true;

    if (typeof AuthManager !== 'undefined') {
        if (typeof AuthManager.stopRealtimeListener === 'function') {
            AuthManager.stopRealtimeListener();
        } else if (typeof AuthManager.stopSessionHeartbeat === 'function') {
            AuthManager.stopSessionHeartbeat();
        }
    }

    let title = 'Access Restricted';
    let message;

    if (reason === 'ACCOUNT_DEACTIVATED' || reason === 'deactivated') {
        title = 'Account Deactivated';
        message = 'Your administrator account has been deactivated by the Super Administrator. Access to the web portal has been revoked. Please contact the Super Administrator if you believe this is an error.';
    } else if (reason === 'ROLE_CHANGED' || reason === 'role_changed') {
        title = 'Account Role Updated';
        message = 'Your account role or permissions have been updated by a Super Administrator. For security reasons and to apply your new permissions, please log in again.';
    } else if (reason === 'FORBIDDEN') {
        title = 'Access Restricted';
        message = 'Your account role has been updated. You no longer hold administrative privileges required to access this dashboard.';
    } else if (reason === 'session_expired') {
        title = 'Session Expired';
        message = 'Your session has expired or you were signed out. Please enter your credentials to log in again.';
    }

    const modal = document.getElementById('access-revoked-modal');
    const titleEl = document.getElementById('access-revoked-title');
    const msgEl = document.getElementById('access-revoked-message');
    const okBtn = document.getElementById('access-revoked-btn');

    if (!modal) {
        window.location.href = '/login';
        return;
    }

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;

    let countdown = 20;
    const updateBtn = () => {
        if (okBtn) okBtn.textContent = `OK (Redirecting in ${countdown}s)`;
    };
    updateBtn();

    const timer = setInterval(() => {
        countdown--;
        if (countdown <= 0) {
            clearInterval(timer);
            doRedirect();
        } else {
            updateBtn();
        }
    }, 1000);

    const doRedirect = async () => {
        clearInterval(timer);
        try {
            if (typeof AuthManager !== 'undefined' && typeof AuthManager.logout === 'function') {
                await AuthManager.logout();
                return;
            }
        } catch (e) { }
        window.location.href = '/login';
    };

    window.handleAccessRevokedOk = doRedirect;
    modal.classList.add('active');
}

// Global HTML escape helper to prevent stored XSS in innerHTML templates
window.escapeHtml = function(val) {
    if (val === null || val === undefined) return '';
    return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};
