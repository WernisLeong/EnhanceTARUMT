const NotificationCenter = {
    notifications: [],
    isOpen: false,
    channel: null,
    unsubscribeFirestore: null,
    _cachedUserId: '',

    // ── Get Active Admin User ID ────────────────────────────────────────────
    get userId() {
        if (this._cachedUserId) return this._cachedUserId;
        if (window._currentAdmin && window._currentAdmin.userId) {
            this._cachedUserId = String(window._currentAdmin.userId).trim();
            return this._cachedUserId;
        }
        return '';
    },

    get STORAGE_KEY() {
        return this.userId ? `tarumt_admin_notifs_${this.userId}` : 'tarumt_admin_notification_history';
    },

    get MUTE_KEY() {
        return this.userId ? `tarumt_admin_muted_${this.userId}` : 'tarumt_admin_alert_muted';
    },

    // ── Mute State (scoped per Admin account in localStorage + Firestore) ──
    get isMuted() {
        try {
            return localStorage.getItem(this.MUTE_KEY) === '1';
        } catch (e) {
            return false;
        }
    },
    set isMuted(val) {
        try {
            if (val) {
                localStorage.setItem(this.MUTE_KEY, '1');
            } else {
                localStorage.setItem(this.MUTE_KEY, '0');
            }
        } catch (e) {}
    },

    // ── Multi-Tab Coordination Channel ──────────────────────────────────────
    _initChannel() {
        if (typeof BroadcastChannel === 'undefined' || !this.userId) return;
        try {
            if (this.channel) {
                this.channel.close();
            }
            this.channel = new BroadcastChannel(`tarumt_admin_sync_${this.userId}`);
            this.channel.onmessage = (event) => {
                const data = event.data;
                if (!data || !data.type) return;

                switch (data.type) {
                    case 'MUTE_CHANGE':
                        this.isMuted = !!data.isMuted;
                        this._renderMuteBtn();
                        break;
                    case 'NOTIF_ADD':
                        if (data.notification && !this.notifications.some(n => n.id === data.notification.id)) {
                            this.notifications.unshift(data.notification);
                            if (this.notifications.length > 200) {
                                const unread = this.notifications.filter(n => !n.read);
                                const read = this.notifications.filter(n => n.read);
                                const available = Math.max(0, 200 - unread.length);
                                this.notifications = unread.concat(read.slice(0, available));
                                this.notifications.sort((a, b) => b.timestamp - a.timestamp);
                            }
                            this.saveToStorage();
                            this.renderBadge();
                            if (this.isOpen) this.renderList();
                            this._shakeBell();
                        }
                        break;
                    case 'MARK_READ':
                        this.notifications.forEach(n => { n.read = true; });
                        this.saveToStorage();
                        this.renderBadge();
                        if (this.isOpen) this.renderList();
                        break;
                    case 'SINGLE_READ':
                        const target = this.notifications.find(n => n.id === data.id);
                        if (target) {
                            target.read = true;
                            this.saveToStorage();
                            this.renderBadge();
                            if (this.isOpen) this.renderList();
                        }
                        break;
                    case 'CLEAR':
                        this.notifications = [];
                        this.saveToStorage();
                        this.renderBadge();
                        if (this.isOpen) this.renderList();
                        break;
                }
            };
        } catch (e) {
            console.warn('[NotificationCenter] BroadcastChannel init warning:', e);
        }
    },

    _broadcast(payload) {
        if (this.channel) {
            try {
                this.channel.postMessage(payload);
            } catch (e) {}
        }
    },

    // ── Init ───────────────────────────────────────────────────────────────
    async init() {
        // 1. Initial fast render from local cache (zero delay/flicker)
        this.loadFromStorage();
        this.renderBadge();
        this.renderList();
        this._renderMuteBtn();

        // 2. Initialize multi-tab coordination channel
        this._initChannel();

        // 3. Setup iOS / iPadOS WebKit AudioContext User-Gesture Unblocker
        this._setupAudioUnlock();

        // 4. Dropdown outside click handler
        document.addEventListener('click', (e) => {
            const container = document.getElementById('notification-bell-container');
            if (container && !container.contains(e.target)) {
                this.closeDropdown();
            }
        });

        // 4b. Touch / Click Event Delegation for notification items (ensures 100% reliable mobile/iPad navigation)
        const listEl = document.getElementById('notification-list');
        if (listEl && !listEl._boundDelegation) {
            listEl._boundDelegation = true;
            listEl.addEventListener('click', (e) => {
                const item = e.target.closest('.notification-item');
                if (!item) return;
                e.stopPropagation();
                const notifId = item.getAttribute('data-notif-id');
                if (notifId) {
                    NotificationCenter.handleNotificationClick(notifId);
                }
            });
        }

        // 4c. Tab refocus tracking to eliminate toast storm after window switching
        window._lastTabWakeTime = Date.now();
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                window._lastTabWakeTime = Date.now();
            }
        });
        window.addEventListener('focus', () => {
            window._lastTabWakeTime = Date.now();
        });

        // 5. Fetch persistent state from Firestore via Backend
        await this.syncFromBackend();

        // 6. Attach Firestore real-time listener for cross-device/cross-window updates
        this.attachFirestoreListener();
    },

    // ── iOS / iPadOS WebKit Audio Unblocker ──────────────────────────────────
    _audioCtx: null,
    _setupAudioUnlock() {
        const unlock = () => {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                if (!this._audioCtx || this._audioCtx.state === 'closed') {
                    this._audioCtx = new AudioCtx();
                }
                if (this._audioCtx && this._audioCtx.state === 'suspended') {
                    this._audioCtx.resume().catch(() => {});
                }
                // Play a brief silent tone to force WebKit audio pipeline active
                try {
                    const osc = this._audioCtx.createOscillator();
                    const gain = this._audioCtx.createGain();
                    gain.gain.value = 0.0001;
                    osc.connect(gain);
                    gain.connect(this._audioCtx.destination);
                    osc.start(0);
                    osc.stop(this._audioCtx.currentTime + 0.02);
                } catch(e) {}
            } catch (e) {}
        };
        ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(evt => {
            document.addEventListener(evt, unlock, { once: true, passive: true });
        });
    },

    async syncFromBackend() {
        if (!this.userId) return;
        try {
            const res = await API.get('/api/notifications');
            if (res && res.success) {
                // Restore mute preference
                if (typeof res.alert_muted === 'boolean') {
                    this.isMuted = res.alert_muted;
                    this._renderMuteBtn();
                }

                // Restore notifications
                if (Array.isArray(res.notifications) && res.notifications.length > 0) {
                    this.notifications = res.notifications;
                    this.saveToStorage();
                    this.renderBadge();
                    if (this.isOpen) this.renderList();
                } else if (this.notifications.length > 0) {
                    // First-time migration: Push existing local notifications to Firestore
                    API.post('/api/notifications/sync-batch', { notifications: this.notifications }).catch(() => {});
                }
            }
        } catch (err) {
            console.warn('[NotificationCenter] Sync from backend warning:', err);
        }
    },

    attachFirestoreListener() {
        if (!this.userId) return;
        if (typeof window.subscribeToFirestoreAdminData !== 'function') return;

        try {
            if (this.unsubscribeFirestore) {
                this.unsubscribeFirestore();
            }
            this.unsubscribeFirestore = window.subscribeToFirestoreAdminData(this.userId, (data) => {
                if (!data) return;

                // Sync Alert / Mute preference if changed remotely
                if (typeof data.alert_muted === 'boolean' && data.alert_muted !== this.isMuted) {
                    this.isMuted = data.alert_muted;
                    this._renderMuteBtn();
                }

                // Sync notifications array
                if (Array.isArray(data.notifications)) {
                    const clearedTime = this._clearedAt || 0;
                    // Filter out remote notifications that are older than our explicit clear action
                    const remoteValid = data.notifications.filter(n => {
                        const ts = n.timestamp || 0;
                        return ts > clearedTime;
                    });

                    // Build merged list deduplicated by id
                    const seen = new Set();
                    const merged = [];

                    // Keep local notifications if newer than clear time
                    this.notifications.forEach(n => {
                        if (n && n.id && !seen.has(n.id) && (n.timestamp || 0) > clearedTime) {
                            seen.add(n.id);
                            merged.push(n);
                        }
                    });

                    remoteValid.forEach(n => {
                        if (n && n.id && !seen.has(n.id)) {
                            seen.add(n.id);
                            merged.push(n);
                        }
                    });

                    merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

                    const prevUnread = this.getUnreadCount();
                    this.notifications = merged.slice(0, 200);
                    this.saveToStorage();
                    this.renderBadge();
                    if (this.isOpen) this.renderList();

                    // If new unread arrived from remote and increased, trigger bell shake
                    if (this.getUnreadCount() > prevUnread) {
                        this._shakeBell();
                    }
                }
            });
        } catch (e) {
            console.warn('[NotificationCenter] attachFirestoreListener warning:', e);
        }
    },

    cleanup() {
        if (this.unsubscribeFirestore) {
            try { this.unsubscribeFirestore(); } catch (e) {}
            this.unsubscribeFirestore = null;
        }
        if (this.channel) {
            try { this.channel.close(); } catch (e) {}
            this.channel = null;
        }
    },

    // ── Storage Cache ──────────────────────────────────────────────────────
    loadFromStorage() {
        try {
            const clearedStr = localStorage.getItem(`tarumt_admin_cleared_${this.userId}`);
            if (clearedStr) this._clearedAt = parseInt(clearedStr, 10);
            const data = localStorage.getItem(this.STORAGE_KEY);
            this.notifications = data ? JSON.parse(data) : [];
        } catch (e) {
            this.notifications = [];
        }
    },

    saveToStorage() {
        try {
            if (this.notifications.length > 1000) {
                this.notifications = this.notifications.slice(0, 1000);
            }
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.notifications));
        } catch (e) {}
    },

    // ── Core: Add Notification ─────────────────────────────────────────────
    addNotification({ module, type, title, message, targetId = null }) {
        if (this._clearedAt && (Date.now() - this._clearedAt < 3000)) return;

        const dedupeKey = `${module}_${targetId || ''}_${title}_${message}`;

        // Deduplicate in memory: discard ONLY exact identical events within 3 seconds (status changes on the same post are never blocked)
        const isDuplicate = this.notifications.some(n => {
            const sameTarget  = targetId && n.targetId && String(n.targetId) === String(targetId);
            const sameContent = n.title === title && n.message === message;
            const isRecent    = (Date.now() - n.timestamp) < 3000;
            return sameTarget && sameContent && isRecent;
        });
        if (isDuplicate) return;

        const notif = {
            id:        'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            module:    module    || 'dashboard',
            type:      type      || 'info',
            title:     title     || 'New System Alert',
            message:   message   || '',
            targetId:  targetId,
            timestamp: Date.now(),
            read:      false
        };

        this.notifications.unshift(notif);
        if (this.notifications.length > 1000) {
            this.notifications = this.notifications.slice(0, 1000);
        }
        this.saveToStorage();
        this.renderBadge();
        if (this.isOpen) {
            this.renderList();
        }

        // 0. Display floating Banner Toast on screen (with background tab & window-refocus storm suppression)
        try {
            const modStyle = this.getModuleBadgeStyle(module);
            const isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
            const now = Date.now();
            // Suppress toast banners if tab was just refocused in the last 3 seconds (accumulated background updates)
            const justRefocused = (now - (window._lastTabWakeTime || 0)) < 3000;
            this._recentToastTimes = (this._recentToastTimes || []).filter(t => now - t < 3500);

            if (isTabVisible && !justRefocused) {
                if (this._recentToastTimes.length === 0) {
                    this._recentToastTimes.push(now);
                    if (typeof showToast === 'function') {
                        const toastText = `[${modStyle.label}] ${title}${message ? `: ${message}` : ''}`;
                        showToast(toastText, 'info');
                    }
                } else if (this._recentToastTimes.length === 1) {
                    this._recentToastTimes.push(now);
                    if (typeof showToast === 'function') {
                        showToast(`🔔 Updates received. View notification center.`, 'info');
                    }
                }
            }
        } catch (e) {}

        // 1. Bell shake animation
        this._shakeBell();

        // 2. Play ding sound with atomic race-condition lock
        if (!this.isMuted) {
            this._playDing(dedupeKey);
        }

        // 3. Multi-Tab sync lock: Scoped per user so different admin accounts never block each other
        const userPrefix = this.userId || 'anon';
        const safeLockKey = `tarumt_sync_lock_${userPrefix}_${dedupeKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const now = Date.now();
        let alreadySyncing = false;
        try {
            const lastSync = parseInt(localStorage.getItem(safeLockKey) || '0', 10);
            if (lastSync && (now - lastSync) < 3000) {
                alreadySyncing = true;
            } else {
                localStorage.setItem(safeLockKey, String(now));
                setTimeout(() => {
                    try { localStorage.removeItem(safeLockKey); } catch (e) {}
                }, 4000);
            }
        } catch (e) {}

        // 4. Broadcast to other open tabs
        this._broadcast({ type: 'NOTIF_ADD', notification: notif });

        // 5. Save to Firestore via backend (only 1 tab executes this)
        if (!alreadySyncing) {
            API.post('/api/notifications', { notification: notif }).catch(err => {
                console.warn('[NotificationCenter] Remote save warning:', err);
            });
        }
    },

    // ── Bell Shake Animation ───────────────────────────────────────────────
    _shakeBell() {
        const btn = document.getElementById('notification-bell-btn');
        if (!btn) return;
        btn.classList.remove('bell-shake');
        void btn.offsetWidth; // Force CSS reflow
        btn.classList.add('bell-shake');
        btn.addEventListener('animationend', () => btn.classList.remove('bell-shake'), { once: true });
    },

    // ── Soft Ding Sound with Fast Cross-Tab Lock ──────────────────────────
    _playDing(dedupeKey = null) {
        if (this.isMuted) return;

        const now = Date.now();

        // Atomic fast cross-tab mutex via localStorage
        try {
            const lastDing = parseInt(localStorage.getItem('tarumt_last_ding_time') || '0', 10);
            const lastKey  = localStorage.getItem('tarumt_last_ding_key') || '';
            if (dedupeKey && lastKey === dedupeKey && (now - lastDing) < 2500) return;
            if ((now - lastDing) < 350) return;
            localStorage.setItem('tarumt_last_ding_time', String(now));
            if (dedupeKey) localStorage.setItem('tarumt_last_ding_key', dedupeKey);
        } catch (e) {}

        this._executeAudioDing();
    },

    _executeAudioDing() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this._audioCtx || this._audioCtx.state === 'closed') {
                this._audioCtx = new AudioCtx();
            }
            const ctx = this._audioCtx;
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }

            // Two-tone rising chime: soft bell-like C5 → G5
            const playTone = (freq, startTime, duration, peakGain) => {
                const osc  = ctx.createOscillator();
                const gain = ctx.createGain();
                const filt = ctx.createBiquadFilter();

                filt.type = 'lowpass';
                filt.frequency.value = 4500;

                osc.connect(filt);
                filt.connect(gain);
                gain.connect(ctx.destination);

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, startTime);

                // Bell-like envelope: fast attack, gentle decay
                gain.gain.setValueAtTime(0.0001, startTime);
                gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
                gain.gain.exponentialRampToValueAtTime(peakGain * 0.55, startTime + 0.08);
                gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

                osc.start(startTime);
                osc.stop(startTime + duration);
            };

            const t = ctx.currentTime;
            playTone(523.25, t,        0.55, 0.28); // C5 — first note (clear volume)
            playTone(783.99, t + 0.17, 0.65, 0.22); // G5 — second note (rising, softer)

            // Do NOT call ctx.close() so that AudioContext stays permanently unlocked on iOS/iPadOS WebKit!
        } catch (e) {
            console.warn('[NotificationCenter Audio Error]', e);
        }
    },

    // ── Mute Toggle ────────────────────────────────────────────────────────
    toggleMute() {
        this.isMuted = !this.isMuted;
        this._renderMuteBtn();

        // Play feedback test ding when unmuting
        if (!this.isMuted) {
            this._executeAudioDing();
        }

        // Broadcast to other tabs
        this._broadcast({ type: 'MUTE_CHANGE', isMuted: this.isMuted });

        // Persist to Firestore
        API.post('/api/notifications/mute', { alert_muted: this.isMuted }).catch(() => {});
    },

    _renderMuteBtn() {
        const btn = document.getElementById('notif-mute-btn');
        if (!btn) return;
        if (this.isMuted) {
            btn.className = 'btn-notif-mute muted';
            btn.title     = 'Alert sound is MUTED – click to enable';
            btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                <path d="M18.63 13A17.89 17.89 0 0 1 18 8"></path>
                <path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"></path>
                <path d="M18 8a6 6 0 0 0-9.33-5"></path>
                <line x1="1" y1="1" x2="23" y2="23"></line>
            </svg> Mute`;
        } else {
            btn.className = 'btn-notif-mute sound-on';
            btn.title     = 'Alert sound is ON – click to mute';
            btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg> Alert`;
        }
    },

    // ── Dropdown Controls ──────────────────────────────────────────────────
    getUnreadCount() {
        return this.notifications.filter(n => !n.read).length;
    },

    toggleDropdown() {
        if (this.isOpen) {
            this.closeDropdown();
        } else {
            this.openDropdown();
        }
    },

    openDropdown() {
        const dropdown = document.getElementById('notification-dropdown');
        if (!dropdown) return;
        dropdown.classList.add('active');
        this.isOpen = true;
        this.renderList();
        this._renderMuteBtn();
    },

    closeDropdown() {
        const dropdown = document.getElementById('notification-dropdown');
        if (!dropdown) return;
        dropdown.classList.remove('active');
        this.isOpen = false;
    },

    markAllAsRead() {
        this.notifications.forEach(n => { n.read = true; });
        this.saveToStorage();
        this.renderBadge();
        this.renderList();

        this._broadcast({ type: 'MARK_READ' });
        API.post('/api/notifications/mark-read', {}).catch(() => {});
    },

    clearAll() {
        this._clearedAt = Date.now();
        try {
            localStorage.setItem(`tarumt_admin_cleared_${this.userId}`, String(this._clearedAt));
        } catch (e) {}
        this.notifications = [];
        this.saveToStorage();
        this.renderBadge();
        this.renderList();

        this._broadcast({ type: 'CLEAR' });
        API.post('/api/notifications/clear', {}).catch(() => {});
    },

    // ── Click To View Corresponding Entity ─────────────────────────────────
    handleNotificationClick(id) {
        const notif = this.notifications.find(n => n.id === id);
        if (!notif) return;

        notif.read = true;
        this.saveToStorage();
        this.renderBadge();
        this.closeDropdown();

        this._broadcast({ type: 'SINGLE_READ', id: id });
        API.post('/api/notifications/mark-read', { notif_id: id }).catch(() => {});

        // 0. Check if notification belongs to a Super-Admin-only module (users / reports)
        //    when the current account is a regular Admin (e.g. former Super Admin demoted to Admin)
        if (notif.module === 'users' || notif.module === 'reports') {
            const curUser = (window.AuthManager && window.AuthManager.currentUser) || {};
            const curRole = String(curUser.role || window._currentAdmin?.role || '').trim().toLowerCase();
            const curPerm = String(curUser.permissions || window._currentAdmin?.permissions || '').trim().toUpperCase();
            const roleBadge = document.getElementById('user-display-role');
            const badgeRole = roleBadge ? roleBadge.textContent.trim().toLowerCase() : '';
            const effectiveRole = curRole || badgeRole;
            const isSuper =
                curPerm === 'SUPERADMIN_ACCESS' ||
                curPerm.includes('USER_MANAGEMENT') ||
                curPerm.includes('ALL_PERMISSIONS') ||
                ((effectiveRole === 'super admin' || effectiveRole.includes('super')) && curPerm !== 'ADMIN_ACCESS');

            if (!isSuper) {
                if (typeof showToast === 'function') {
                    const modLabel = notif.module === 'users' ? 'User Management' : 'Reports & PDF Export';
                    showToast(`Access Denied: You do not have Super Administrator privileges to access ${modLabel}.`, 'error');
                }
                return;
            }
        }

        // 1. Switch to target module (safely resolving global or window function)
        const switchFn = window.switchNavModule || (typeof switchNavModule === 'function' ? switchNavModule : null);
        if (notif.module && switchFn) {
            switchFn(notif.module);
        }

        // On mobile / tablet, ensure viewport scrolls smoothly to top
        if (typeof window !== 'undefined' && window.innerWidth <= 1024) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        const targetId = notif.targetId;

        // 2. Automatically navigate to & open target details (with adaptive delay for mobile WebKit)
        const isMobileDevice = typeof window !== 'undefined' && window.innerWidth <= 1024;
        const navDelay = isMobileDevice ? 600 : 350;

        setTimeout(async () => {
            try {
                if (notif.module === 'forum') {
                    if (typeof ForumModule !== 'undefined') {
                        if (typeof ForumModule.loadPosts === 'function') {
                            await ForumModule.loadPosts();
                        }
                        if (targetId && typeof ForumModule.openPostDetail === 'function') {
                            const exists = ForumModule.allPosts && ForumModule.allPosts.some(p => String(p.post_id || p.id) === String(targetId));
                            if (exists) {
                                ForumModule.openPostDetail(targetId, true);
                            } else {
                                if (typeof showToast === 'function') {
                                    showToast('The referenced post is no longer available.', 'info');
                                }
                            }
                        }
                    }
                } else if (notif.module === 'replacement') {
                    if (typeof ReplacementModule !== 'undefined') {
                        if (typeof ReplacementModule.loadRequests === 'function') {
                            await ReplacementModule.loadRequests();
                        }
                        if (targetId && typeof ReplacementModule.openReviewModal === 'function') {
                            ReplacementModule.openReviewModal(targetId);
                        }
                    }
                } else if (notif.module === 'lostfound') {
                    if (typeof LostFoundModule !== 'undefined') {
                        if (typeof LostFoundModule.loadData === 'function') {
                            await LostFoundModule.loadData();
                        }
                        if (typeof LostFoundModule.openItemDetailModal === 'function') {
                            let effectiveItemId = targetId;
                            let item = null;
                            if (effectiveItemId && LostFoundModule.allItems && LostFoundModule.allItems.length > 0) {
                                item = LostFoundModule.allItems.find(i =>
                                    String(i.item_id || i.id).toLowerCase() === String(effectiveItemId).toLowerCase()
                                );
                            }
                            const titleMatch = (notif.message || '').match(/"([^"]+)"/) || (notif.title || '').match(/"([^"]+)"/);
                            const itemTitle = titleMatch ? titleMatch[1].trim() : null;
                            if (!item && itemTitle && LostFoundModule.allItems) {
                                item = LostFoundModule.allItems.find(i =>
                                    i.title && i.title.toLowerCase().trim() === itemTitle.toLowerCase().trim()
                                );
                            }
                            if (!item && itemTitle && LostFoundModule.allItems) {
                                item = LostFoundModule.allItems.find(i =>
                                    i.title && (notif.message || '').toLowerCase().includes(i.title.toLowerCase())
                                );
                            }

                            const realItemId = item ? (item.item_id || item.id) : effectiveItemId;
                            if (realItemId) {
                                LostFoundModule.openItemDetailModal(realItemId);
                            }
                            window.scrollTo({ top: 0, behavior: 'instant' });
                        }
                    }
                } else if (notif.module === 'users') {
                    if (typeof UsersModule !== 'undefined') {
                        if (typeof UsersModule.loadUsers === 'function') {
                            await UsersModule.loadUsers(true);
                        }
                        const isBatchImportNotif =
                            (notif.title || '').toLowerCase().includes('batch import') ||
                            (notif.message || '').toLowerCase().includes('via batch file upload');
                        if (isBatchImportNotif) {
                            if (typeof UsersModule.backToList === 'function') {
                                UsersModule.backToList();
                            }
                            window.scrollTo({ top: 0, behavior: 'instant' });
                        } else if (typeof UsersModule.viewUserDetail === 'function') {
                            let effectiveUserId = targetId;
                            if (!effectiveUserId || String(effectiveUserId).startsWith('L0') || String(effectiveUserId).startsWith('log_') || String(effectiveUserId).startsWith('notif_')) {
                                const idMatch = (notif.message || '').match(/\(([A-Za-z0-9_-]{4,})\)/) || (notif.title || '').match(/\(([A-Za-z0-9_-]{4,})\)/);
                                if (idMatch) effectiveUserId = idMatch[1];
                                else effectiveUserId = null;
                            }
                            let user = null;
                            if (effectiveUserId && UsersModule.allUsers && UsersModule.allUsers.length > 0) {
                                user = UsersModule.allUsers.find(u =>
                                    String(u.user_id || u.id).toLowerCase() === String(effectiveUserId).toLowerCase()
                                );
                            }
                            if (!user && UsersModule.allUsers) {
                                const nameMatch = (notif.message || '').match(/for\s+([^(]+?)\s*(\(|$)/i);
                                if (nameMatch) {
                                    const rawName = nameMatch[1].trim().toLowerCase();
                                    user = UsersModule.allUsers.find(u =>
                                        (u.name && u.name.toLowerCase() === rawName) ||
                                        (u.name && u.name.toLowerCase().includes(rawName))
                                    );
                                }
                            }
                            const realUid = user ? (user.user_id || user.id) : effectiveUserId;
                            if (realUid) {
                                UsersModule.viewUserDetail(realUid);
                            }
                            window.scrollTo({ top: 0, behavior: 'instant' });
                        }
                    }
                } else if (notif.module === 'leave') {
                    if (typeof LeaveModule !== 'undefined') {
                        if (typeof LeaveModule.loadApplications === 'function') {
                            await LeaveModule.loadApplications();
                        }
                        if (targetId && typeof LeaveModule.openReviewModal === 'function') {
                            LeaveModule.openReviewModal(targetId);
                        }
                    }
                } else if (notif.module === 'reports') {
                    if (switchFn) {
                        switchFn('reports');
                    }
                }
            } catch (err) {
                console.warn('[Notification Click] Failed to open target detail:', err);
            }
        }, navDelay);
    },

    // ── Render ─────────────────────────────────────────────────────────────
    renderBadge() {
        const badge       = document.getElementById('notification-badge');
        const headerBadge = document.getElementById('notification-unread-count-badge');
        const unreadCount = this.getUnreadCount();

        if (badge) {
            badge.style.display = unreadCount > 0 ? 'flex' : 'none';
            badge.textContent   = unreadCount > 99 ? '99+' : unreadCount;
        }
        if (headerBadge) {
            headerBadge.textContent      = unreadCount > 0 ? `${unreadCount} unread` : 'All read';
            headerBadge.style.background = unreadCount > 0 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(100, 116, 139, 0.2)';
            headerBadge.style.color      = unreadCount > 0 ? '#f87171' : '#94a3b8';
        }
    },

    formatTimeAgo(timestamp) {
        const diffMs  = Date.now() - timestamp;
        const diffSec = Math.floor(diffMs / 1000);
        if (diffSec < 45) return 'Just now';
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHour = Math.floor(diffMin / 60);
        if (diffHour < 24) return `${diffHour}h ago`;
        return `${Math.floor(diffHour / 24)}d ago`;
    },

    getModuleBadgeStyle(module) {
        const styles = {
            'forum':       { bg: 'rgba(99, 102, 241, 0.2)',  color: '#a5b4fc', icon: '📝', label: 'Forum' },
            'replacement': { bg: 'rgba(245, 158, 11, 0.2)',  color: '#fcd34d', icon: '📅', label: 'Replacement' },
            'lostfound':   { bg: 'rgba(16, 185, 129, 0.2)', color: '#6ee7b7', icon: '🔍', label: 'Lost & Found' },
            'leave':       { bg: 'rgba(168, 85, 247, 0.2)', color: '#c084fc', icon: '📋', label: 'Leave' },
            'users':       { bg: 'rgba(14, 165, 233, 0.2)', color: '#7dd3fc', icon: '👤', label: 'Users' },
            'reports':     { bg: 'rgba(236, 72, 153, 0.2)', color: '#f472b6', icon: '📊', label: 'Reports' }
        };
        return styles[module] || { bg: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1', icon: '🔔', label: 'System' };
    },

    renderList() {
        const listContainer = document.getElementById('notification-list');
        if (!listContainer) return;

        if (this.notifications.length === 0) {
            listContainer.innerHTML = `
                <div class="notification-empty">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity: 0.35; margin-bottom: 8px;">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                    </svg>
                    <p style="margin: 0; font-size: 0.85rem; color: var(--text-muted); font-weight: 500;">No notifications yet</p>
                    <span style="font-size: 0.75rem; color: var(--text-muted); opacity: 0.7; margin-top: 3px;">Real-time campus updates will appear here</span>
                </div>
            `;
            return;
        }

        const totalCount = this.notifications.length;
        const displayList = this.notifications;

        let itemsHtml = displayList.map(n => {
            const mod       = this.getModuleBadgeStyle(n.module);
            const timeStr   = this.formatTimeAgo(n.timestamp);
            const unreadCls = n.read ? '' : 'unread';

            return `
                <div class="notification-item ${unreadCls}" data-notif-id="${n.id}">
                    <div class="notification-icon" style="background: ${mod.bg}; color: ${mod.color};">
                        <span>${mod.icon}</span>
                    </div>
                    <div class="notification-content">
                        <div class="notification-header-row">
                            <span class="notification-module-pill" style="background: ${mod.bg}; color: ${mod.color};">${mod.label}</span>
                            <span class="notification-time">${timeStr}</span>
                        </div>
                        <div class="notification-title">${n.title}</div>
                        ${n.message ? `<div class="notification-msg">${n.message}</div>` : ''}
                    </div>
                    ${!n.read ? `<span class="notification-unread-dot" title="Unread"></span>` : ''}
                </div>
            `;
        }).join('');

        listContainer.innerHTML = itemsHtml;
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        NotificationCenter.init();
    });
} else {
    NotificationCenter.init();
}

window.addEventListener('beforeunload', () => {
    if (typeof NotificationCenter !== 'undefined') {
        NotificationCenter.cleanup();
    }
});
