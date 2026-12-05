const AuthManager = {
    currentUser: null,
    _firestoreUnsubscribe: null,
    _listenerRetryTimer: null,
    _watchdogTimer: null,
    _activeListeningKey: null,

    async startRealtimeListener(userId, firebaseUid) {
        const targetId = userId || (this.currentUser ? (this.currentUser.user_id || this.currentUser.id) : null);
        const targetFbUid = firebaseUid || (this.currentUser ? this.currentUser.firebase_uid : null);
        const listeningKey = String(targetId || targetFbUid || '');

        if (!listeningKey) return;

        if (this._firestoreUnsubscribe && this._activeListeningKey === listeningKey) {
            return;
        }

        this.stopRealtimeListener();

        try {
            const firebaseClientUrl = (window._firebaseClientUrl || '/static/js/firebase-client.js');
            const { subscribeToUserDocument } = await import(firebaseClientUrl);
            this._activeListeningKey = listeningKey;
            this.startWatchdog(targetId, targetFbUid);

            this._firestoreUnsubscribe = await subscribeToUserDocument(
                targetId,
                (userData) => this.handleRealtimeUserUpdate(userData),
                (error) => this.handleRealtimeListenerError(targetId, targetFbUid, error),
                targetFbUid
            );
            console.log('[AuthManager] Realtime Firestore onSnapshot listener active for user: ' + targetId + (targetFbUid ? ' (fbUid: ' + targetFbUid + ')' : ''));
        } catch (err) {
            console.warn('[AuthManager] Could not start Firestore realtime listener:', err);
            this.handleRealtimeListenerError(targetId, targetFbUid, err);
        }
    },

    handleRealtimeUserUpdate(userData) {
        if (!userData) return;
        if (typeof isAccessRevocationModalShowing !== 'undefined' && isAccessRevocationModalShowing) {
            this.stopRealtimeListener();
            return;
        }

        const newStatus = (userData.status || '').toLowerCase();
        const newRole = userData.role || '';
        const newPerm = userData.permissions || '';

        if (newStatus && newStatus !== 'active') {
            console.warn('[AuthManager Realtime] Account deactivated detected via Firestore onSnapshot.');
            this.stopRealtimeListener();
            if (typeof showAccessRevokedAndLogout === 'function') {
                showAccessRevokedAndLogout('ACCOUNT_DEACTIVATED');
            } else {
                this.redirectToLogin('deactivated');
            }
            return;
        }

        const isForbidden = ['Staff', 'Student'].includes(newRole) || 
                            ['STAFF_ACCESS', 'STUDENT_ACCESS'].includes(newPerm) ||
                            (newPerm && !['SUPERADMIN_ACCESS', 'ADMIN_ACCESS'].includes(newPerm));

        if (isForbidden) {
            console.warn('[AuthManager Realtime] Role/Permissions changed to unauthorized (' + newRole + ' / ' + newPerm + ') detected via Firestore onSnapshot.');
            this.stopRealtimeListener();
            if (typeof showAccessRevokedAndLogout === 'function') {
                showAccessRevokedAndLogout('FORBIDDEN');
            } else {
                this.redirectToLogin('role_changed');
            }
            return;
        }

        if (this.currentUser) {
            const roleChanged = newRole && this.currentUser.role && (this.currentUser.role !== newRole);
            const permChanged = newPerm && this.currentUser.permissions && (this.currentUser.permissions !== newPerm);
            if (roleChanged || permChanged) {
                console.warn('[AuthManager Realtime] Role/Permissions change detected (' + (this.currentUser.role) + ' -> ' + newRole + '). Redirecting to login.');
                this.stopRealtimeListener();
                if (typeof showAccessRevokedAndLogout === 'function') {
                    showAccessRevokedAndLogout('ROLE_CHANGED');
                } else {
                    this.redirectToLogin('role_changed');
                }
                return;
            }

            let hasChanged = false;
            if (userData.name && this.currentUser.name !== userData.name) {
                this.currentUser.name = userData.name;
                hasChanged = true;
            }
            if (hasChanged) {
                this.updateUI();
            }
        }
    },

    handleRealtimeListenerError(userId, firebaseUid, error) {
        console.warn('[AuthManager Realtime] Firestore connection notice:', error?.message || error);

        if (typeof this._firestoreUnsubscribe === 'function') {
            try { this._firestoreUnsubscribe(); } catch (e) {}
            this._firestoreUnsubscribe = null;
        }
        this._activeListeningKey = null;

        this.startWatchdog(userId, firebaseUid);

        if (typeof isAccessRevocationModalShowing === 'undefined' || !isAccessRevocationModalShowing) {
            if (this._listenerRetryTimer) clearTimeout(this._listenerRetryTimer);
            this._listenerRetryTimer = setTimeout(() => {
                console.log('[AuthManager Realtime] Attempting to reconnect Firestore onSnapshot listener...');
                this.startRealtimeListener(userId, firebaseUid);
            }, 10000);
        }
    },

    startWatchdog(userId, firebaseUid) {
        if (this._watchdogTimer) return;

        this._watchdogTimer = setInterval(async () => {
            if (document.hidden) return;
            if (typeof isAccessRevocationModalShowing !== 'undefined' && isAccessRevocationModalShowing) {
                this.stopRealtimeListener();
                return;
            }
            try {
                const data = await API.get('/api/auth/me');
                if (data && data.success && data.user) {
                    const status = (data.user.status || '').toLowerCase();
                    const role = data.user.role || '';
                    const perm = data.user.permissions || '';
                    if (status !== 'active') {
                        this.stopRealtimeListener();
                        if (typeof showAccessRevokedAndLogout === 'function') {
                            showAccessRevokedAndLogout('ACCOUNT_DEACTIVATED');
                        }
                        return;
                    }
                    const isForbidden = ['Staff', 'Student'].includes(role) || 
                                        ['STAFF_ACCESS', 'STUDENT_ACCESS'].includes(perm) ||
                                        (perm && !['SUPERADMIN_ACCESS', 'ADMIN_ACCESS'].includes(perm));
                    if (isForbidden) {
                        this.stopRealtimeListener();
                        if (typeof showAccessRevokedAndLogout === 'function') {
                            showAccessRevokedAndLogout('FORBIDDEN');
                        }
                        return;
                    }
                    if (this.currentUser) {
                        const roleChanged = role && this.currentUser.role && (this.currentUser.role !== role);
                        const permChanged = perm && this.currentUser.permissions && (this.currentUser.permissions !== perm);
                        if (roleChanged || permChanged) {
                            console.warn('[AuthManager Watchdog] Role/Permissions change detected. Redirecting to login.');
                            this.stopRealtimeListener();
                            if (typeof showAccessRevokedAndLogout === 'function') {
                                showAccessRevokedAndLogout('ROLE_CHANGED');
                            } else {
                                this.redirectToLogin('role_changed');
                            }
                            return;
                        }

                        let changed = false;
                        if (data.user.name && this.currentUser.name !== data.user.name) {
                            this.currentUser.name = data.user.name;
                            changed = true;
                        }
                        if (changed) this.updateUI();
                    }
                }
            } catch (e) {

            }
        }, 30000);
    },

    stopRealtimeListener() {
        this._activeListeningKey = null;
        if (this._watchdogTimer) {
            clearInterval(this._watchdogTimer);
            this._watchdogTimer = null;
        }
        if (this._listenerRetryTimer) {
            clearTimeout(this._listenerRetryTimer);
            this._listenerRetryTimer = null;
        }
        if (typeof this._firestoreUnsubscribe === 'function') {
            try {
                this._firestoreUnsubscribe();
            } catch (e) {
                console.warn('[AuthManager Realtime] Unsubscribe error:', e);
            }
            this._firestoreUnsubscribe = null;
        }
    },

    stopSessionHeartbeat() {
        this.stopRealtimeListener();
    },

    redirectToLogin(reason) {
        if (window.location.pathname !== '/login') {
            const url = reason ? `/login?reason=${encodeURIComponent(reason)}` : '/login';
            window.location.href = url;
        }
    },

    async validateSession() {
        try {
            const data = await API.get('/api/auth/me');
            if (data && data.success && data.user) {
                this.currentUser = data.user;
                this.updateUI();
                this.startWatchdog(data.user.user_id || data.user.id, data.user.firebase_uid);
                this.startRealtimeListener(data.user.user_id || data.user.id, data.user.firebase_uid);
            }
        } catch (err) {
            const errCode = (err && err.data && err.data.error) || '';
            if (typeof showAccessRevokedAndLogout === 'function') {
                showAccessRevokedAndLogout(errCode || 'FORBIDDEN', err.message);
            } else {
                this.redirectToLogin(errCode || 'role_changed');
            }
        }
    },

    async init() {
        try {
            const data = await API.get('/api/auth/me');
            if (data && data.success && data.user) {
                this.currentUser = data.user;
                this.updateUI();
                this.startWatchdog(data.user.user_id || data.user.id, data.user.firebase_uid);
                this.startRealtimeListener(data.user.user_id || data.user.id, data.user.firebase_uid);
            } else {
                showAccessRevokedAndLogout('session_expired');
            }
        } catch (err) {
            const errCode = (err && err.data && err.data.error) || '';
            showAccessRevokedAndLogout(errCode || 'FORBIDDEN');
        }
    },

    updateUI() {
        if (!this.currentUser) return;

        window._currentAdmin = {
            userId: this.currentUser.user_id || this.currentUser.id || '',
            firebaseUid: this.currentUser.firebase_uid || '',
            name: this.currentUser.name || '',
            email: this.currentUser.email || '',
            role: this.currentUser.role || '',
            permissions: this.currentUser.permissions || ''
        };

        const nameEl = document.getElementById('user-display-name');
        const roleEl = document.getElementById('user-display-role');

        if (nameEl) nameEl.textContent = this.currentUser.name;
        if (roleEl) {
            roleEl.textContent = this.currentUser.role;
            const roleClass = (this.currentUser.role || '').toLowerCase().replace(/\s+/g, '-');
            roleEl.className = `user-role-badge role-${roleClass}`;
        }

        const isSuperAdmin = (this.currentUser.permissions === 'SUPERADMIN_ACCESS') || 
                             (this.currentUser.role === 'Super Admin' && this.currentUser.permissions !== 'ADMIN_ACCESS');

        const superAdminMenu = document.querySelectorAll('.super-admin-only');
        superAdminMenu.forEach(el => {
            if (isSuperAdmin) {
                el.style.display = 'flex';
            } else {
                el.style.display = 'none';
            }
        });

        // If user is not superadmin and currently viewing a restricted module, redirect to dashboard
        if (!isSuperAdmin) {
            const activeNav = document.querySelector('.nav-item.active');
            if (activeNav && (activeNav.dataset.module === 'users' || activeNav.dataset.module === 'reports')) {
                if (typeof switchNavModule === 'function') {
                    switchNavModule('dashboard');
                }
            }
        }
    },

    async handleLogin(email, password) {
        try {
            const { loginWithFirebase } = await import(window._firebaseClientUrl || '/static/js/firebase-client.js');
            const data = await loginWithFirebase(email, password);
            if (data && data.success) {
                showCenterLoginModal(
                    'Login Successful',
                    'Welcome to TAR UMT Admin Portal. Redirecting to Dashboard...',
                    true
                );
                setTimeout(() => window.location.href = '/', 1200);
            }
        } catch (err) {
            const errorMsg = err.message && err.message !== 'HTTP Error 401'
                ? err.message
                : 'Invalid email address or password. Please check your administrator credentials and try again.';

            const isAccessDenied = errorMsg.includes('Access Denied') || errorMsg.includes('deactivated') || errorMsg.includes('restricted');
            showCenterLoginModal(
                isAccessDenied ? 'Access Denied' : 'Authentication Failed',
                errorMsg,
                false
            );
        }
    },

    async handlePasswordReset(email) {
        try {
            const response = await fetch('/api/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim().toLowerCase() })
            });
            const data = await response.json();
            if (response.ok && data.success) {
                showCenterLoginModal('Reset Email Sent', data.message || `Password reset link has been sent to '${email}'. Please check your inbox.`, true);
                const modal = document.getElementById('reset-password-modal');
                if (modal) modal.classList.remove('active');
            } else {
                showCenterLoginModal('Reset Failed', data.message || 'Failed to send reset email. Please try again.', false);
            }
        } catch (err) {
            showCenterLoginModal('Reset Failed', err.message || 'Network error occurred. Please try again.', false);
        }
    },

    async logout() {
        this.stopRealtimeListener();
        try {
            try {
                const { logoutFromFirebase } = await import(window._firebaseClientUrl || '/static/js/firebase-client.js');
                await logoutFromFirebase();
            } catch (fbErr) {}
            await API.post('/api/auth/logout', {});
        } catch (err) {
            console.warn('[Logout] Backend session clear error:', err);
        } finally {
            window.location.href = '/login';
        }
    },

    redirectToLogin() {
        if (window.location.pathname !== '/login') {
            window.location.href = '/login';
        }
    }
};

const ProfileModule = {
    _otpTimer: null,
    _otpCountdown: 0,
    _isOtpVerified: false,

    async open() {
        let user = AuthManager.currentUser;
        if (!user) {
            try {
                const data = await API.get('/api/auth/me');
                if (data && data.success && data.user) {
                    AuthManager.currentUser = data.user;
                    user = data.user;
                    AuthManager.updateUI();
                }
            } catch (e) {
                console.warn('[ProfileModule] Could not load user profile:', e);
            }
        }
        if (!user) {
            showToast('Unable to load profile data. Please refresh.', 'warning');
            return;
        }

        const initials = (user.name || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

        const initialsEl = document.getElementById('profile-modal-initials');
        if (initialsEl) initialsEl.textContent = initials;

        const fullNameEl = document.getElementById('profile-modal-full-name');
        if (fullNameEl) fullNameEl.textContent = user.name;

        const emailEl = document.getElementById('profile-modal-email');
        if (emailEl) emailEl.textContent = user.email;

        const roleEl = document.getElementById('profile-modal-role-badge');
        if (roleEl) {
            roleEl.textContent = user.role;
            const roleClass = (user.role || '').toLowerCase().replace(/\s+/g, '-');
            roleEl.className = `user-role-badge role-${roleClass}`;
        }

        const nameInputEl = document.getElementById('profile-modal-name-input');
        if (nameInputEl) nameInputEl.value = user.name;

        const emailInputEl = document.getElementById('profile-modal-email-input');
        if (emailInputEl) emailInputEl.value = user.email;

        const roleInputEl = document.getElementById('profile-modal-role-input');
        if (roleInputEl) roleInputEl.value = user.role;

        const step1Email = document.getElementById('profile-step1-email-preview');
        if (step1Email) step1Email.textContent = user.email;

        this.togglePasswordSection(false);

        const modal = document.getElementById('my-profile-modal');
        if (modal) modal.classList.add('active');
    },

    close() {
        const modal = document.getElementById('my-profile-modal');
        if (modal) modal.classList.remove('active');
        this.togglePasswordSection(false);
    },

    togglePasswordSection(forceState) {
        const section = document.getElementById('profile-password-section');
        const toggleBtn = document.getElementById('btn-toggle-password-section');
        if (!section) return;

        const isCurrentlyOpen = section.style.display !== 'none';
        const shouldOpen = forceState !== undefined ? forceState : !isCurrentlyOpen;

        section.style.display = shouldOpen ? 'block' : 'none';
        if (toggleBtn) {

            toggleBtn.style.display = shouldOpen ? 'none' : 'flex';
        }

        this.resetWizard();

        if (shouldOpen) {
            const user = AuthManager.currentUser;
            const step1Email = document.getElementById('profile-step1-email-preview');
            if (step1Email && user) step1Email.textContent = user.email;
        }
    },

    resetWizard() {
        this._isOtpVerified = false;

        const step1Card = document.getElementById('profile-pwd-step-1');
        if (step1Card) step1Card.style.display = 'block';

        const step2Card = document.getElementById('profile-pwd-step-2');
        if (step2Card) step2Card.style.display = 'none';

        const step1Badge = document.getElementById('step-badge-1');
        const step1Indicator = document.getElementById('pwd-step-indicator-1');
        const connector = document.getElementById('pwd-step-connector');
        const step2Badge = document.getElementById('step-badge-2');
        const step2Indicator = document.getElementById('pwd-step-indicator-2');

        if (step1Badge) {
            step1Badge.textContent = '1';
            step1Badge.style.background = 'rgba(6, 182, 212, 0.2)';
            step1Badge.style.borderColor = 'var(--accent-cyan)';
            step1Badge.style.color = '#fff';
        }
        if (step1Indicator) {
            step1Indicator.style.color = 'var(--accent-cyan)';
            step1Indicator.style.opacity = '1';
        }
        if (connector) {
            connector.style.background = 'rgba(255, 255, 255, 0.12)';
        }
        if (step2Badge) {
            step2Badge.textContent = '2';
            step2Badge.style.background = 'rgba(255, 255, 255, 0.08)';
            step2Badge.style.borderColor = 'var(--border-glass)';
            step2Badge.style.color = 'var(--text-muted)';
        }
        if (step2Indicator) {
            step2Indicator.style.color = 'var(--text-muted)';
            step2Indicator.style.opacity = '0.6';
        }

        const otpInput = document.getElementById('profile-otp-code');
        if (otpInput) otpInput.value = '';

        const newPwd = document.getElementById('profile-new-password');
        const confirmPwd = document.getElementById('profile-confirm-password');
        if (newPwd) {
            newPwd.value = '';
            newPwd.type = 'password';
        }
        if (confirmPwd) {
            confirmPwd.value = '';
            confirmPwd.type = 'password';
        }

        const helper = document.getElementById('profile-otp-helper');
        if (helper) {
            helper.innerHTML = "Click <strong>Send Code</strong> above to receive the code (valid for 10 min).";
            helper.style.color = 'var(--text-muted)';
        }

        const verifyBtn = document.getElementById('btn-verify-profile-otp');
        const verifyBtnText = document.getElementById('btn-verify-otp-text');
        if (verifyBtn) verifyBtn.disabled = false;
        if (verifyBtnText) verifyBtnText.textContent = 'Verify Code';

        const saveBtn = document.getElementById('btn-save-new-password');
        const saveBtnText = document.getElementById('btn-save-pwd-text');
        if (saveBtn) saveBtn.disabled = false;
        if (saveBtnText) saveBtnText.textContent = 'Save New Password';
    },

    togglePwdVisibility(inputId, iconId) {
        const input = document.getElementById(inputId);
        const icon = document.getElementById(iconId);
        if (!input || !icon) return;

        const isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';

        if (isHidden) {

            icon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"/>`;
        } else {

            icon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>`;
        }
    },

    async sendOtp() {
        const sendBtn = document.getElementById('btn-send-profile-otp');
        const sendBtnText = document.getElementById('btn-send-profile-otp-text');
        const helper = document.getElementById('profile-otp-helper');

        if (this._otpCountdown > 0) {
            showToast(`Please wait ${this._otpCountdown}s before requesting a new code.`, 'warning');
            return;
        }

        try {
            if (sendBtn) sendBtn.disabled = true;
            if (sendBtnText) sendBtnText.textContent = 'Sending...';

            const res = await API.post('/api/auth/profile/send-otp', {});
            if (res && res.success) {
                showToast(res.message || 'Verification code sent to your email!', 'success');
                if (helper) {
                    helper.innerHTML = '✨ <strong>Code sent!</strong> Please check your institutional email (valid for 10 min).';
                    helper.style.color = 'var(--accent-cyan)';
                }
                this.startOtpCountdown(60);
                const otpInput = document.getElementById('profile-otp-code');
                if (otpInput) otpInput.focus();
            } else {
                throw new Error(res.message || 'Failed to send verification code.');
            }
        } catch (err) {
            showToast(err.message || 'Error sending verification email', 'error');
            if (sendBtn) sendBtn.disabled = false;
            if (sendBtnText) sendBtnText.textContent = 'Send Code';
        }
    },

    startOtpCountdown(seconds = 60) {
        clearInterval(this._otpTimer);
        this._otpCountdown = seconds;

        const sendBtn = document.getElementById('btn-send-profile-otp');
        const sendBtnText = document.getElementById('btn-send-profile-otp-text');

        if (sendBtn) sendBtn.disabled = true;
        if (sendBtnText) sendBtnText.textContent = `Resend (${this._otpCountdown}s)`;

        this._otpTimer = setInterval(() => {
            this._otpCountdown--;
            if (this._otpCountdown > 0) {
                if (sendBtnText) sendBtnText.textContent = `Resend (${this._otpCountdown}s)`;
            } else {
                clearInterval(this._otpTimer);
                this._otpCountdown = 0;
                if (sendBtn) sendBtn.disabled = false;
                if (sendBtnText) sendBtnText.textContent = 'Resend Code';
            }
        }, 1000);
    },

    async verifyOtpCode() {
        const otpInput = document.getElementById('profile-otp-code');
        const verifyBtn = document.getElementById('btn-verify-profile-otp');
        const verifyBtnText = document.getElementById('btn-verify-otp-text');

        const otpCode = otpInput ? otpInput.value.trim() : '';

        if (!otpCode || otpCode.length !== 6) {
            showToast('Please enter the full 6-digit verification code.', 'warning');
            if (otpInput) otpInput.focus();
            return;
        }

        try {
            if (verifyBtn) verifyBtn.disabled = true;
            if (verifyBtnText) verifyBtnText.textContent = 'Verifying...';

            const res = await API.post('/api/auth/profile/verify-otp', { otp_code: otpCode });
            if (res && res.success) {
                this._isOtpVerified = true;
                showToast(res.message || 'Identity verified successfully!', 'success');

                const step1Badge = document.getElementById('step-badge-1');
                const step1Indicator = document.getElementById('pwd-step-indicator-1');
                const connector = document.getElementById('pwd-step-connector');
                const step2Badge = document.getElementById('step-badge-2');
                const step2Indicator = document.getElementById('pwd-step-indicator-2');

                if (step1Badge) {
                    step1Badge.innerHTML = '✓';
                    step1Badge.style.background = 'rgba(16, 185, 129, 0.2)';
                    step1Badge.style.borderColor = 'var(--accent-emerald)';
                    step1Badge.style.color = '#34d399';
                }
                if (step1Indicator) {
                    step1Indicator.style.color = '#34d399';
                }
                if (connector) {
                    connector.style.background = 'var(--accent-emerald)';
                }
                if (step2Badge) {
                    step2Badge.style.background = 'rgba(99, 102, 241, 0.25)';
                    step2Badge.style.borderColor = 'var(--accent-primary)';
                    step2Badge.style.color = '#fff';
                }
                if (step2Indicator) {
                    step2Indicator.style.color = 'var(--accent-primary)';
                    step2Indicator.style.opacity = '1';
                }

                const step1Card = document.getElementById('profile-pwd-step-1');
                const step2Card = document.getElementById('profile-pwd-step-2');
                if (step1Card) step1Card.style.display = 'none';
                if (step2Card) {
                    step2Card.style.display = 'block';
                    step2Card.style.animation = 'fadeIn 0.3s ease';
                }

                const newPwdInput = document.getElementById('profile-new-password');
                if (newPwdInput) newPwdInput.focus();
            } else {
                throw new Error(res.message || 'Invalid verification code.');
            }
        } catch (err) {
            showToast(err.message || 'Verification failed. Please check the code.', 'error');
        } finally {
            if (verifyBtn) verifyBtn.disabled = false;
            if (verifyBtnText) verifyBtnText.textContent = 'Verify Code';
        }
    },

    async submitNewPassword() {
        if (!this._isOtpVerified) {
            showToast('Please complete email verification first.', 'warning');
            return;
        }

        const newPwdInput = document.getElementById('profile-new-password');
        const confirmPwdInput = document.getElementById('profile-confirm-password');
        const saveBtn = document.getElementById('btn-save-new-password');
        const saveBtnText = document.getElementById('btn-save-pwd-text');

        const newPassword = newPwdInput ? newPwdInput.value.trim() : '';
        const confirmPassword = confirmPwdInput ? confirmPwdInput.value.trim() : '';

        if (!newPassword || !confirmPassword) {
            showToast('Please enter and confirm your new password.', 'warning');
            return;
        }

        if (newPassword.length < 8) {
            showToast('Password must be at least 8 characters long.', 'warning');
            if (newPwdInput) newPwdInput.focus();
            return;
        }
        if (!/[A-Z]/.test(newPassword)) {
            showToast('Password must include at least one uppercase letter (A–Z).', 'warning');
            if (newPwdInput) newPwdInput.focus();
            return;
        }
        if (!/[a-z]/.test(newPassword)) {
            showToast('Password must include at least one lowercase letter (a–z).', 'warning');
            if (newPwdInput) newPwdInput.focus();
            return;
        }
        if (!/[0-9]/.test(newPassword)) {
            showToast('Password must include at least one digit (0–9).', 'warning');
            if (newPwdInput) newPwdInput.focus();
            return;
        }
        if (!/[!@#$%^&*()\-_=+\[\]{};:'",.<>?\/\\|`~]/.test(newPassword)) {
            showToast('Password must include at least one special character (e.g. !@#$%).', 'warning');
            if (newPwdInput) newPwdInput.focus();
            return;
        }

        if (newPassword !== confirmPassword) {
            showToast('Passwords do not match. Please verify.', 'error');
            if (confirmPwdInput) confirmPwdInput.focus();
            return;
        }

        try {
            if (saveBtn) saveBtn.disabled = true;
            if (saveBtnText) saveBtnText.textContent = 'Saving...';

            const res = await API.post('/api/auth/profile/change-password', {
                new_password: newPassword,
                confirm_password: confirmPassword
            });

            if (res && res.success) {
                showToast(res.message || 'Password updated successfully!', 'success');
                this.close();
            } else {
                throw new Error(res.message || 'Failed to update password.');
            }
        } catch (err) {
            showToast(err.message || 'Failed to update password.', 'error');
        } finally {
            if (saveBtn) saveBtn.disabled = false;
            if (saveBtnText) saveBtnText.textContent = 'Save New Password';
        }
    },

    // Live password requirement checker — called on input event of profile-new-password
    checkPwdRequirements(val) {
        const checks = {
            'req-length':  val.length >= 8,
            'req-upper':   /[A-Z]/.test(val),
            'req-lower':   /[a-z]/.test(val),
            'req-digit':   /[0-9]/.test(val),
            'req-special': /[!@#$%^&*()\-_=+\[\]{};:'",.<>?\/\\|`~]/.test(val)
        };
        const labels = {
            'req-length':  'At least 8 characters',
            'req-upper':   'At least one uppercase letter (A\u2013Z)',
            'req-lower':   'At least one lowercase letter (a\u2013z)',
            'req-digit':   'At least one digit (0\u20139)',
            'req-special': 'At least one special character (!@#$%^&*)'
        };
        for (const [id, met] of Object.entries(checks)) {
            const el = document.getElementById(id);
            if (el) {
                el.classList.toggle('met', met);
                el.textContent = (met ? '\u2713 ' : '\u2717 ') + labels[id];
            }
        }
    },

    async save(e) {
        e.preventDefault();
        const user = AuthManager.currentUser;
        if (!user) return;

        const newName = document.getElementById('profile-modal-name-input').value.trim();
        if (!newName) return;

        try {
            const data = await API.put(`/api/users/${user.id}`, { name: newName });
            if (data.success) {
                AuthManager.currentUser.name = newName;
                const nameEl = document.getElementById('user-display-name');
                if (nameEl) nameEl.textContent = newName;
                const initialsEl = document.getElementById('profile-modal-initials');
                if (initialsEl) initialsEl.textContent = newName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                const fullNameEl = document.getElementById('profile-modal-full-name');
                if (fullNameEl) fullNameEl.textContent = newName;

                showToast('Profile name updated successfully', 'success');
                this.close();
            }
        } catch (err) {
            showToast(err.message || 'Failed to update profile', 'error');
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    if (window.location.pathname === '/login') {
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const email = document.getElementById('email').value;
                const password = document.getElementById('password').value;
                AuthManager.handleLogin(email, password);
            });
        }

        const resetForm = document.getElementById('reset-password-form');
        if (resetForm) {
            resetForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const email = document.getElementById('reset-email').value;
                AuthManager.handlePasswordReset(email);
            });
        }
    } else {
        AuthManager.init();
    }
});
