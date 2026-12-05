const ForumModule = {
    allPosts: [],
    currentImagesData: [],
    currentCommentImages: [],
    currentReplyImages: {},
    currentPostId: null,
    currentDrawerPostImages: [],
    modalImages: [],
    modalImageIndex: 0,
    currentReplyTarget: null,

    formatForumId(id) {
        const sid = String(id || '').trim();
        if (sid.startsWith('F')) return sid;
        return 'F' + sid.padStart(9, '0');
    },

    getAuthorNameColor(item) {
        if (!item) return '';
        const role = String(item.author_role || item.user_role || '').toLowerCase().trim();
        if (role === 'super admin' || role === 'superadmin') {
            return 'color: #fb7185;';
        }
        if (role === 'admin') {
            return 'color: #c084fc;';
        }
        if (!role) {
            const nameLow = String(item.author_name || '').toLowerCase();
            if (nameLow.includes('super admin')) return 'color: #fb7185;';
            if (nameLow.includes('administrator') || nameLow === 'admin') return 'color: #c084fc;';
        }
        return '';
    },

    _loadingPromise: null,

    async loadPosts(forceRefresh = false) {
        // If already loading and not forced, return existing promise to avoid duplicate requests
        if (this._loadingPromise && !forceRefresh) return this._loadingPromise;
        // Cancel any stale loading lock before forcing a new one
        if (forceRefresh) this._loadingPromise = null;
        this._loadingPromise = (async () => {
            try {
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                const data = await API.get('/api/forum/posts');
                if (data.success) {
                    this.allPosts = data.posts || [];
                    this.filterPosts();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                }
            } catch (err) {
                showToast(err.message || 'Failed to load forum posts', 'error');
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
        const posts = this.allPosts || [];
        const todayStr = this._getTodayStr();
        // Today's posts only
        const total = posts.filter(p => (p.created_at || '').startsWith(todayStr)).length;
        // Today's hidden posts
        const hidden = posts.filter(p => p.status === 'hidden' && (p.created_at || '').startsWith(todayStr)).length;
        // Today's active posts
        const active = posts.filter(p => p.status === 'active' && (p.created_at || '').startsWith(todayStr)).length;
        // Today's comments (from posts created today)
        const comments = posts
            .filter(p => (p.created_at || '').startsWith(todayStr))
            .reduce((sum, p) => sum + (p.comments_count ?? (p.comments ? p.comments.length : 0)), 0);
        const el = id => document.getElementById(id);
        if (el('forum-kpi-total')) el('forum-kpi-total').textContent = total;
        if (el('forum-kpi-hidden')) el('forum-kpi-hidden').textContent = hidden;
        if (el('forum-kpi-active')) el('forum-kpi-active').textContent = active;
        if (el('forum-kpi-comments')) el('forum-kpi-comments').textContent = comments;
    },

    truncate(str, maxLen = 160) {
        if (!str) return '';
        return str.length > maxLen ? str.slice(0, maxLen).trimEnd() + '…' : str;
    },

    _isImgValid(url) {
        if (!url || typeof url !== 'string') return false;
        return (
            url.startsWith('http://') ||
            url.startsWith('https://') ||
            (url.startsWith('data:image/') && url.length > 100)
        );
    },

    getValidImages(item) {
        if (!item) return [];
        const result = [];
        if (Array.isArray(item.images)) {

            const sorted = [...item.images].sort((a, b) => {
                const orderA = (typeof a === 'object' && a !== null && a.display_order !== undefined) ? Number(a.display_order) : 0;
                const orderB = (typeof b === 'object' && b !== null && b.display_order !== undefined) ? Number(b.display_order) : 0;
                return orderA - orderB;
            });
            sorted.forEach(img => {
                const url = typeof img === 'string' ? img : (img && img.image_url);
                if (this._isImgValid(url)) result.push(url);
            });
        }
        if (result.length === 0 && item.image_url && this._isImgValid(item.image_url)) {
            result.push(item.image_url);
        }
        return result;
    },

    renderPostsList(posts) {
        const container = document.getElementById('forum-posts-container');
        if (!container) return;

        if (posts.length === 0) {
            container.innerHTML = `
            <div style="text-align:center; padding: 60px 20px; color: var(--text-muted);">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:12px; opacity:0.4;">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <p>No forum posts found.</p>
            </div>`;
            return;
        }

        container.innerHTML = posts.map(p => this._renderCard(p)).join('');
    },

    _renderCard(p) {
        const postId = p.post_id || p.id;
        const commentCount = p.comments_count ?? (p.comments ? p.comments.length : 0);
        const viewsCount = p.views ?? 0;
        const likesCount = p.likes ?? 0;
        const preview = this.truncate(p.content, 220);
        const images = this.getValidImages(p);
        const imageCount = (p.image_count !== undefined) ? p.image_count : images.length;
        const isActive = p.status === 'active';

        return `
        <div class="glass-card forum-post-card ${!isActive ? 'post-card-hidden' : ''}" id="post-card-${postId}">
            <div class="forum-card-inner">

                <!-- Top: title / badges / hide button -->
                <div class="forum-card-top">
                    <div class="forum-card-top-left">
                        <div class="forum-card-badges">
                            <span class="badge" style="background:rgba(99,102,241,0.15);color:#a5b4fc;border:1px solid rgba(99,102,241,0.3);">${p.category || 'General'}</span>
                            ${p.is_anonymous ? `
                            <span class="badge badge-anonymous-tag" title="Submitted as anonymous, real author visible to Admin" style="font-size:0.75rem;padding:3px 8px;">
                                (Posted as Anonymous)
                            </span>` : ''}
                            <span class="forum-card-id">${ForumModule.formatForumId(postId)}</span>
                        </div>
                        <span class="forum-card-title" onclick="ForumModule.openPostDetail('${postId}')">${escapeHtml(p.title)}</span>
                        <div class="forum-card-byline">
                            <span>Posted by</span>
                            <strong style="${this.getAuthorNameColor(p)}">${escapeHtml(p.author_name)}</strong>
                            <span class="dot">·</span>
                            <span>${escapeHtml(p.created_at || '')}</span>
                        </div>
                    </div>
                    ${isActive
                        ? `<button class="forum-hide-btn" onclick="ForumModule.moderatePost('${postId}', 'hidden')">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
                            Hide
                           </button>`
                        : `<button class="forum-hide-btn" onclick="ForumModule.moderatePost('${postId}', 'active')" style="background:rgba(16,185,129,0.15);color:#34d399;">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                            Unhide
                           </button>`
                    }
                </div>

                <!-- Content preview -->
                <p class="forum-card-preview">${escapeHtml(preview)}</p>

                <!-- Post image(s) / photos indicator -->
                ${images.length > 0 ? `
                <div class="forum-card-images-strip" onclick="ForumModule.openPostDetail('${postId}')" title="Click to view full post & photos">
                    ${images.slice(0, 3).map((imgUrl, idx) => `
                        <div class="forum-card-image">
                            <img src="${imgUrl}" alt="Post thumbnail" onerror="this.parentElement.style.display='none'">
                            ${(idx === 2 && images.length > 3) ? `
                            <span class="image-count-tag">+${images.length - 3}</span>` : ''}
                        </div>
                    `).join('')}
                    ${images.length > 1 ? `<span style="font-size:0.75rem;color:var(--text-muted);align-self:center;margin-left:4px;">${images.length} photos</span>` : ''}
                </div>` : (imageCount > 0 ? `
                <div class="forum-card-images-strip" onclick="ForumModule.openPostDetail('${postId}')" title="Click to view full post & photos" style="cursor:pointer;margin-top:8px;">
                    <div style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;background:rgba(99,102,241,0.12);border:1px solid rgba(99,102,241,0.25);border-radius:6px;color:#a5b4fc;font-size:0.78rem;font-weight:500;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        <span>${imageCount} ${imageCount === 1 ? 'photo' : 'photos'} attached · Click to view</span>
                    </div>
                </div>` : '')}

            </div>

            <!-- Footer: Engagement Stats & Actions -->
            <div class="forum-card-footer">
                <div class="forum-card-stats">
                    <span class="stat-badge stat-badge-views" title="${viewsCount} Total Views">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                        <span>${viewsCount}</span>
                    </span>
                    <span class="stat-badge stat-badge-likes" title="${likesCount} Total Likes">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>
                        <span>${likesCount}</span>
                    </span>
                    <div class="stat-badge stat-badge-comments comment-count-badge" onclick="ForumModule.openPostDetail('${postId}')" title="${commentCount} Comments">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                        </svg>
                        <span>${commentCount}</span>
                    </div>
                </div>
                <div class="forum-card-actions">
                    <button class="forum-view-btn" onclick="ForumModule.openPostDetail('${postId}')">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                        </svg>
                        View Post & Comments
                    </button>
                </div>
            </div>
        </div>`;
    },

    /* ── Open full post in side drawer ── */
    async openPostDetail(postId) {
        const drawer = document.getElementById('post-detail-drawer');
        const backdrop = document.getElementById('post-detail-backdrop');
        const content = document.getElementById('post-detail-content');

        if (!drawer || !content) return;
        this.currentPostId = postId;

        // Show drawer immediately with loading state
        content.innerHTML = `
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding: 80px 20px; gap: 16px;">
            <div class="spinner"></div>
            <span style="color:var(--text-muted); font-size:0.88rem;">Loading post & comments...</span>
        </div>`;

        drawer.classList.add('open');
        if (backdrop) backdrop.classList.add('open');
        document.body.style.overflow = 'hidden';

        try {
            const data = await API.get(`/api/forum/posts/${postId}`);
            if (data.success && data.post) {
                this._renderDrawer(data.post);
            } else {
                content.innerHTML = `
                <div style="padding:60px 40px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:14px;">
                    <div style="font-size:2.5rem; opacity:0.4;">📄</div>
                    <div style="color:var(--text-muted); font-size:0.95rem;">This post is no longer available or has been removed.</div>
                    <button onclick="ForumModule.closePostDetail()" style="margin-top:8px; padding:8px 20px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid var(--border-glass); color:var(--text-primary); cursor:pointer; font-size:0.85rem;">Close</button>
                </div>`;
            }
        } catch (err) {
            const isNotFound = err.status === 404 || (err.message && (err.message.toLowerCase().includes('not found') || err.message.toLowerCase().includes('404')));
            content.innerHTML = `
            <div style="padding:60px 40px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:14px;">
                <div style="font-size:2.5rem; opacity:0.4;">${isNotFound ? '📄' : '⚠️'}</div>
                <div style="color:var(--text-muted); font-size:0.95rem;">${isNotFound ? 'This post is no longer available or has been removed.' : 'Unable to load post. Please try again.'}</div>
                <button onclick="ForumModule.closePostDetail()" style="margin-top:8px; padding:8px 20px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid var(--border-glass); color:var(--text-primary); cursor:pointer; font-size:0.85rem;">Close</button>
            </div>`;
        }
    },

    closePostDetail() {
        const drawer = document.getElementById('post-detail-drawer');
        const backdrop = document.getElementById('post-detail-backdrop');
        if (drawer) drawer.classList.remove('open');
        if (backdrop) backdrop.classList.remove('open');
        document.body.style.overflow = '';
        this.currentPostId = null;
        this.currentCommentImages = [];
        this.currentReplyImages = {};
        this.clearReplyTarget();
    },

    _renderDrawer(p) {
        const postId = p.post_id || p.id;
        const postImages = this.getValidImages(p);
        this.currentDrawerPostImages = postImages;
        this.currentCommentImages = [];
        this.currentReplyImages = {};
        this.clearReplyTarget();

        document.getElementById('post-detail-content').innerHTML = `
        <div class="drawer-post-header">
            <div class="drawer-meta-row">
                <span class="badge" style="background:rgba(99,102,241,0.15);color:#a5b4fc;border:1px solid rgba(99,102,241,0.3);">${p.category || 'General'}</span>
                ${p.is_anonymous ? `
                <span class="badge badge-anonymous-banner" title="Submitted as anonymous, real author visible to Admin" style="font-size:0.75rem;padding:3px 8px;">
                    (Posted as Anonymous)
                </span>` : ''}
                <span style="font-family:monospace;font-size:0.72rem;color:var(--text-muted);">${ForumModule.formatForumId(postId)}</span>
                ${p.status === 'active'
                    ? `<button class="btn btn-danger" onclick="ForumModule.moderatePost('${postId}', 'hidden')" style="margin-left:auto;display:flex;align-items:center;gap:5px;font-size:0.78rem;padding:5px 12px;">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                        Hide Post
                       </button>`
                    : `<button class="btn btn-success" onclick="ForumModule.moderatePost('${postId}', 'active')" style="margin-left:auto;display:flex;align-items:center;gap:5px;font-size:0.78rem;padding:5px 12px;background:rgba(16,185,129,0.2);color:#34d399;border:1px solid rgba(16,185,129,0.4);">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                        Unhide Post
                       </button>`
                }
            </div>
            <h2 class="drawer-title">${p.title}</h2>
            <div class="drawer-author-row">
                <div class="author-avatar">${(p.author_name || '?')[0].toUpperCase()}</div>
                <div>
                    <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary);display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span style="${this.getAuthorNameColor(p)}">${p.author_name}</span>
                    </div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">${p.created_at || ''}</div>
                </div>
            </div>

            <!-- Drawer Engagement Stats Bar -->
            <div class="drawer-stats-row">
                <span class="drawer-stat-item" title="Total Views">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    <strong>${p.views ?? 0}</strong> Views
                </span>
                <span class="drawer-stat-item" title="Total Likes" style="color:#60a5fa;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>
                    <strong style="color:#60a5fa;">${p.likes ?? 0}</strong> Likes
                </span>
                <span class="drawer-stat-item" title="Total Comments" style="color:#38bdf8;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    <strong style="color:#38bdf8;">${p.comments_count ?? (p.comments ? p.comments.length : 0)}</strong> Comments
                </span>
            </div>
        </div>

        <!-- Post Content (Text First) -->
        <div class="drawer-post-content">${(p.content || '').replace(/\n/g, '<br>')}</div>

        <!-- Single or Multi-Image Presentation (Photos After Text) -->
        ${postImages.length === 1 ? `
        <div class="drawer-image-wrap" onclick="ForumModule.openPostImage(0)" style="cursor:zoom-in;" title="Click to preview photo">
            <img src="${postImages[0]}" alt="Post image" onerror="this.parentElement.style.display='none'">
        </div>
        <div style="font-size: 0.72rem; color: var(--text-muted); text-align: center; margin-top: 4px; margin-bottom: 8px;">💡 Click photo to view in full preview</div>` : ''}

        ${postImages.length > 1 ? `
        <div class="img-carousel-wrap" id="post-carousel-${postId}">
            <button class="img-carousel-btn img-carousel-prev" onclick="ForumModule.scrollCarousel('post-carousel-${postId}', -1)" title="Previous photos">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <div class="img-carousel-track" id="post-carousel-${postId}-track">
                ${postImages.map((img, idx) => `
                    <div class="img-carousel-item" onclick="ForumModule.openPostImage(${idx})" title="Click to preview">
                        <img src="${img}" alt="Post image ${idx+1}" onerror="this.parentElement.style.display='none'">
                    </div>
                `).join('')}
            </div>
            <button class="img-carousel-btn img-carousel-next" onclick="ForumModule.scrollCarousel('post-carousel-${postId}', 1)" title="Next photos">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
            <span class="img-carousel-count">${postImages.length} photos</span>
        </div>
        <div style="font-size: 0.72rem; color: var(--text-muted); text-align: center; margin-top: 4px; margin-bottom: 8px;">💡 Click photo to view in full preview</div>` : ''}

        <!-- Comments Section -->
        <div class="drawer-comments-section">
            ${this._buildCommentsHTML(p)}
        </div>`;
    },

    _buildCommentsListHTML(p) {
        const postId = p.post_id || p.id;
        const comments = p.comments || [];
        const isPostHidden = p.status !== 'active';

        const commentMap = {};
        comments.forEach(c => {
            const id = c.comment_id || c.id;
            commentMap[id] = c;
        });

        function getRootParentId(c) {
            let current = c;
            let depth = 0;
            while (current && current.parent_id && depth < 10) {
                const parent = commentMap[current.parent_id];
                if (!parent) return current.parent_id;
                current = parent;
                depth++;
            }
            return current.comment_id || current.id;
        }

        const topComments = comments.filter(c => !c.parent_id);
        const repliesByParent = {};
        comments.forEach(c => {
            if (c.parent_id) {
                const rootId = getRootParentId(c);
                if (!repliesByParent[rootId]) repliesByParent[rootId] = [];
                repliesByParent[rootId].push(c);
            }
        });

        const listHTML = topComments.length === 0
            ? `<p style="font-size:0.85rem;color:var(--text-muted);padding:16px 0;">No comments yet. Be the first to start the discussion!</p>`
            : topComments.map(c => {
                const commentId = c.comment_id || c.id;
                const commentImages = this.getValidImages(c);
                const subreplies = repliesByParent[commentId] || [];

                const isSelfHidden = c.status !== 'active';

                const isVisuallyHidden = isPostHidden || isSelfHidden;
                const canReplyComment = !isPostHidden && !isSelfHidden;
                const authorEscaped = (c.author_name || '').replace(/'/g, "\\'");

                return `
                <div class="drawer-comment-thread" id="comment-thread-${commentId}">
                    <!-- Parent Comment -->
                    <div class="drawer-comment ${isVisuallyHidden ? 'comment-hidden' : ''}" id="comment-node-${commentId}">
                        <div class="drawer-comment-header">
                            <div class="author-avatar author-avatar-sm">${(c.author_name || '?')[0].toUpperCase()}</div>
                            <div style="flex:1;">
                                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <strong style="font-size:0.83rem;${this.getAuthorNameColor(c) || 'color:var(--text-primary);'}">${c.author_name}</strong>
                                    ${c.is_anonymous ? `<span class="badge-anonymous-pill" title="Real identity visible to Admin only">(Posted as Anonymous)</span>` : ''}
                                </div>
                                <div style="font-size:0.72rem;color:var(--text-muted);">${c.created_at || ''}</div>
                            </div>
                            <div style="display:flex;align-items:center;gap:6px;">
                                ${canReplyComment ? `
                                <button class="reply-action-btn" onclick="ForumModule.openInlineReply('${commentId}', '${authorEscaped}')" title="Reply to this comment">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                                    Reply
                                </button>` : ''}
                                ${!isPostHidden ? (c.status === 'active'
                                    ? `<button class="btn btn-danger" onclick="ForumModule.moderateComment('${commentId}', 'hidden')" style="padding:3px 8px;font-size:0.7rem;">Hide</button>`
                                    : `<button class="btn btn-secondary" onclick="ForumModule.moderateComment('${commentId}', 'active')" style="padding:3px 8px;font-size:0.7rem;color:#34d399;border-color:rgba(16,185,129,0.3);">Unhide</button>`
                                ) : ''}
                            </div>
                        </div>
                        ${(c.content && c.content.trim()) ? `<p class="drawer-comment-text">${c.content.replace(/\n/g, '<br>')}</p>` : ''}
                        ${commentImages.length > 0 ? `
                        <div class="img-carousel-wrap img-carousel-comment" id="comment-carousel-${commentId}">
                            <button class="img-carousel-btn img-carousel-prev" onclick="ForumModule.scrollCarousel('comment-carousel-${commentId}', -1)" title="Previous">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                            </button>
                            <div class="img-carousel-track" id="comment-carousel-${commentId}-track">
                                ${commentImages.map((cImg, cIdx) => `
                                    <div class="img-carousel-item img-carousel-item-sm" onclick="ForumModule.openCommentImage('${commentId}', ${cIdx})" title="Click to view">
                                        <img src="${cImg}" alt="Comment photo ${cIdx+1}" onerror="this.parentElement.style.display='none'">
                                    </div>
                                `).join('')}
                            </div>
                            <button class="img-carousel-btn img-carousel-next" onclick="ForumModule.scrollCarousel('comment-carousel-${commentId}', 1)" title="Next">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                            </button>
                            ${commentImages.length > 1 ? `<span class="img-carousel-count">${commentImages.length} photos</span>` : ''}
                        </div>
                        <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 3px;">💡 Click photo to view in full preview</div>` : ''}

                        <!-- Inline Reply Container for this Parent Comment -->
                        <div id="inline-reply-container-${commentId}"></div>
                    </div>

                    <!-- Subreplies List (Nested under parent comment) -->
                    ${subreplies.length > 0 ? `
                    <div style="margin: 4px 0 6px 36px;">
                        <button type="button" class="btn-toggle-replies" id="toggle-replies-btn-${commentId}" onclick="ForumModule.toggleSubreplies('${commentId}')" style="background:rgba(99,102,241,0.08); border:1px solid rgba(99,102,241,0.22); color:var(--accent-cyan); font-size:0.75rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px; padding: 4px 10px; border-radius: 6px; transition: all 0.2s;">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
                            <span>Show Replies (${subreplies.length})</span>
                        </button>
                    </div>
                    <div class="drawer-replies-list" id="subreplies-list-${commentId}" style="display:none;">
                        ${subreplies.map(sub => {
                            const subId = sub.comment_id || sub.id;
                            const subImages = this.getValidImages(sub);

                            // Subreply's own DB status
                            const isSubSelfHidden = sub.status !== 'active';
                            // Visually hidden if post is hidden, parent comment is individually hidden, or subreply is individually hidden
                            const isSubVisuallyHidden = isPostHidden || isSelfHidden || isSubSelfHidden;
                            const canReplySub = !isPostHidden && !isSelfHidden && !isSubSelfHidden;
                            const subAuthorEscaped = (sub.author_name || '').replace(/'/g, "\\'");
                            const directParent = commentMap[sub.parent_id];
                            const replyingToName = directParent ? directParent.author_name : c.author_name;

                            return `
                            <div class="drawer-subreply ${isSubVisuallyHidden ? 'comment-hidden' : ''}" id="comment-node-${subId}">
                                <div class="drawer-subreply-indicator">
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                                    Replying to @${replyingToName}
                                </div>
                                <div class="drawer-comment-header" style="margin-bottom:6px;">
                                    <div class="author-avatar author-avatar-sm" style="width:24px;height:24px;font-size:0.7rem;">${(sub.author_name || '?')[0].toUpperCase()}</div>
                                    <div style="flex:1;">
                                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                            <strong style="font-size:0.8rem;${this.getAuthorNameColor(sub) || 'color:var(--text-primary);'}">${sub.author_name}</strong>
                                            ${sub.is_anonymous ? `<span class="badge-anonymous-pill" style="font-size:0.68rem;" title="Real identity visible to Admin only">(Posted as Anonymous)</span>` : ''}
                                        </div>
                                        <div style="font-size:0.7rem;color:var(--text-muted);">${sub.created_at || ''}</div>
                                    </div>
                                    <div style="display:flex;align-items:center;gap:6px;">
                                        ${canReplySub ? `
                                        <button class="reply-action-btn" onclick="ForumModule.openInlineReply('${subId}', '${subAuthorEscaped}')" style="font-size:0.68rem;padding:2px 6px;">
                                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                                            Reply
                                        </button>` : ''}
                                        ${!isPostHidden && !isSelfHidden ? (sub.status === 'active'
                                            ? `<button class="btn btn-danger" onclick="ForumModule.moderateComment('${subId}', 'hidden')" style="padding:2px 6px;font-size:0.68rem;">Hide</button>`
                                            : `<button class="btn btn-secondary" onclick="ForumModule.moderateComment('${subId}', 'active')" style="padding:2px 6px;font-size:0.68rem;color:#34d399;border-color:rgba(16,185,129,0.3);">Unhide</button>`
                                        ) : ''}
                                    </div>
                                </div>
                                ${(sub.content && sub.content.trim()) ? `<p class="drawer-comment-text" style="padding-left:30px;font-size:0.84rem;">${sub.content.replace(/\n/g, '<br>')}</p>` : ''}
                                ${subImages.length > 0 ? `
                                <div class="img-carousel-wrap img-carousel-comment" id="comment-carousel-${subId}" style="margin-left:30px;">
                                    <div class="img-carousel-track" id="comment-carousel-${subId}-track">
                                        ${subImages.map((sImg, sIdx) => `
                                            <div class="img-carousel-item img-carousel-item-sm" onclick="ForumModule.openCommentImage('${subId}', ${sIdx})" title="Click to view">
                                                <img src="${sImg}" alt="Reply photo ${sIdx+1}" onerror="this.parentElement.style.display='none'">
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                                <div style="font-size: 0.7rem; color: var(--text-muted); margin-left: 30px; margin-top: 3px;">💡 Click photo to view in full preview</div>` : ''}

                                <!-- Inline Reply Container for this Subreply -->
                                <div id="inline-reply-container-${subId}" style="margin-left:30px;"></div>
                            </div>`;
                        }).join('')}
                    </div>` : ''}
                </div>`;
            }).join('');

        return `
        <h4 class="drawer-comments-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            Comments <span class="comment-count-badge" style="margin-left:6px;">${comments.length}</span>
        </h4>
        <div id="drawer-comments-list">
            ${listHTML}
        </div>
        ${isPostHidden ? `
        <div class="drawer-post-hidden-notice">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
            <span>This post is currently hidden. Comments and replies are disabled.</span>
        </div>` : `
        <div class="drawer-add-comment-box" id="drawer-main-comment-box" onclick="ForumModule.closeAllInlineReplies()">
            <!-- Header Title: Top-level comment box only -->
            <div id="drawer-comment-header-title" style="display:flex;align-items:center;">
                <span style="font-size:0.8rem;font-weight:600;color:var(--text-primary);display:flex;align-items:center;gap:6px;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    <span>Add a Comment / Response</span>
                </span>
            </div>
            <textarea id="drawer-new-comment-text" onfocus="ForumModule.closeAllInlineReplies()" onclick="event.stopPropagation(); ForumModule.closeAllInlineReplies();" placeholder="Write a comment or official campus response..."></textarea>
            <div id="drawer-comment-preview-strip" style="display:none;margin-top:8px;margin-bottom:8px;">
                <div id="drawer-comment-thumbs-list" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
                <div>
                    <input type="file" id="drawer-comment-photo-input" accept="image/*" multiple style="display:none;" onchange="ForumModule.handleCommentPhotos(event)">
                    <button type="button" class="btn btn-secondary" onclick="document.getElementById('drawer-comment-photo-input').click()" style="font-size:0.75rem;padding:5px 10px;display:flex;align-items:center;gap:5px;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        Attach Photo(s)
                    </button>
                </div>
                <button id="drawer-new-comment-submit" class="btn btn-primary" onclick="ForumModule.submitComment('${postId}')" style="font-size:0.78rem;padding:6px 14px;">
                    Post Comment
                </button>
            </div>
        </div>`}
        `;
    },

    /* ── Build Comments HTML (alias kept for _renderDrawer) ── */
    _buildCommentsHTML(p) {
        return this._buildCommentsListHTML(p);
    },

    /* ── Smooth In-Place Refresh (No Full Page/Drawer Reload) ── */
    async _refreshCommentsSection(postId, highlightCommentId = null) {
        try {
            const data = await API.get(`/api/forum/posts/${postId}`);
            if (data.success && data.post) {
                const p = data.post;
                const comments = p.comments || [];

                // 1. Preserve scroll position
                const scrollEl = document.getElementById('post-detail-content');
                const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;

                // 2. Re-render ONLY the comments list, not the whole section (avoids double input box)
                const section = document.querySelector('.drawer-comments-section');
                if (section) {
                    // Try to update only the list portion inside the section
                    const listEl = section.querySelector('#drawer-comments-list');
                    const titleEl = section.querySelector('.drawer-comments-title');
                    if (listEl && titleEl) {
                        // Rebuild the list HTML from new data
                        const tempDiv = document.createElement('div');
                        tempDiv.innerHTML = this._buildCommentsListHTML(p);
                        const newTitle = tempDiv.querySelector('.drawer-comments-title');
                        const newList = tempDiv.querySelector('#drawer-comments-list');
                        if (newTitle) titleEl.replaceWith(newTitle);
                        if (newList) listEl.replaceWith(newList);
                    } else {
                        // Fallback: replace whole section (first open of drawer)
                        section.innerHTML = this._buildCommentsListHTML(p);
                    }
                }

                // 3. Restore scroll position
                if (scrollEl) {
                    scrollEl.scrollTop = prevScrollTop;
                }

                // 4. Update comment count on post card without reloading entire post list
                const cnt = p.comments_count ?? comments.length;
                const cardBadge = document.querySelector(`#post-card-${postId} .comment-count-badge`);
                if (cardBadge) {
                    cardBadge.innerHTML = `
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                        </svg>
                        ${cnt} Comment${cnt !== 1 ? 's' : ''}`;
                }

                // 5. Update local cache
                const localPost = this.allPosts.find(item => (item.post_id || item.id) === postId);
                if (localPost) {
                    localPost.comments_count = cnt;
                    localPost.comments = comments;
                }

                // 6. Highlight newly submitted comment/reply
                if (highlightCommentId) {
                    setTimeout(() => {
                        const target = document.getElementById(`comment-node-${highlightCommentId}`);
                        if (target) {
                            const parentList = target.closest('.drawer-replies-list');
                            if (parentList) {
                                parentList.style.display = 'block';
                                const match = parentList.id.match(/^subreplies-list-(.+)$/);
                                if (match) {
                                    const btn = document.getElementById(`toggle-replies-btn-${match[1]}`);
                                    const count = parentList.querySelectorAll('.drawer-subreply').length;
                                    if (btn) {
                                        btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"></polyline></svg><span>Hide Replies (${count})</span>`;
                                    }
                                }
                            }
                            target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            target.classList.add('comment-just-added');
                            setTimeout(() => target.classList.remove('comment-just-added'), 2500);
                        }
                    }, 60);
                }
            }
        } catch (err) {
            console.error('Failed to softly refresh comments:', err);
        }
    },

    toggleSubreplies(commentId) {
        const list = document.getElementById(`subreplies-list-${commentId}`);
        const btn = document.getElementById(`toggle-replies-btn-${commentId}`);
        if (!list || !btn) return;
        const isHidden = (list.style.display === 'none' || getComputedStyle(list).display === 'none');
        list.style.display = isHidden ? 'block' : 'none';
        const count = list.querySelectorAll('.drawer-subreply').length;
        btn.innerHTML = isHidden
            ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"></polyline></svg><span>Hide Replies (${count})</span>`
            : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg><span>Show Replies (${count})</span>`;
    },

    /* ── Inline Reply Handlers (Directly under comment/subreply, no bouncing) ── */
    openInlineReply(commentId, authorName) {
        // 1. Close any other open inline reply box first
        this.closeAllInlineReplies();

        const container = document.getElementById(`inline-reply-container-${commentId}`);
        if (!container) return;

        const postId = this.currentPostId;
        const authorEscaped = (authorName || 'User').replace(/'/g, "\\'");

        container.innerHTML = `
        <div class="inline-reply-box" id="inline-reply-box-${commentId}">
            <div style="font-size:0.75rem;color:#c7d2fe;font-weight:600;display:flex;align-items:center;gap:5px;">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                Replying to @${authorName}
            </div>
            <textarea id="inline-reply-input-${commentId}" placeholder="Write your reply to @${authorName}..."></textarea>
            <div id="inline-reply-preview-${commentId}" style="display:none;margin-top:6px;margin-bottom:6px;">
                <div id="inline-reply-thumbs-${commentId}" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
            </div>
            <div class="inline-reply-actions" style="display:flex;justify-content:space-between;align-items:center;">
                <div>
                    <input type="file" id="inline-reply-photo-input-${commentId}" accept="image/*" multiple style="display:none;" onchange="ForumModule.handleReplyPhotos(event, '${commentId}')">
                    <button type="button" class="btn btn-secondary" onclick="document.getElementById('inline-reply-photo-input-${commentId}').click()" style="font-size:0.72rem;padding:4px 8px;display:flex;align-items:center;gap:4px;">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        Attach Photo
                    </button>
                </div>
                <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-secondary" onclick="ForumModule.closeInlineReply('${commentId}')" style="font-size:0.74rem;padding:4px 10px;">
                        Cancel
                    </button>
                    <button type="button" id="inline-reply-submit-${commentId}" class="btn btn-primary" onclick="ForumModule.submitInlineReply('${postId}', '${commentId}')" style="font-size:0.74rem;padding:4px 14px;">
                        Send Reply
                    </button>
                </div>
            </div>
        </div>
        `;

        // Focus the input right there in-context (no scroll jump!)
        const input = document.getElementById(`inline-reply-input-${commentId}`);
        if (input) input.focus();
    },

    closeInlineReply(commentId) {
        const container = document.getElementById(`inline-reply-container-${commentId}`);
        if (container) container.innerHTML = '';
    },

    closeAllInlineReplies() {
        document.querySelectorAll('[id^="inline-reply-container-"]').forEach(el => {
            el.innerHTML = '';
        });
    },

    async submitInlineReply(postId, parentId) {
        const input = document.getElementById(`inline-reply-input-${parentId}`);
        const content = input ? input.value.trim() : '';
        const replyImgs = (this.currentReplyImages && this.currentReplyImages[parentId]) || [];

        if (!content && replyImgs.length === 0) {
            showToast('Please enter a reply or attach at least one photo.', 'warning');
            return;
        }

        const btn = document.getElementById(`inline-reply-submit-${parentId}`);
        const prevText = btn ? btn.textContent : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Posting...';
        }

        try {
            const data = await API.post(`/api/forum/posts/${postId}/comments`, {
                content: content,
                parent_id: parentId,
                is_anonymous: false,
                images: replyImgs
            });

            if (data.success) {
                showToast('Reply posted successfully!', 'success');
                if (this.currentReplyImages) delete this.currentReplyImages[parentId];
                this.closeInlineReply(parentId);
                const newCommentId = data.comment ? (data.comment.comment_id || data.comment.id) : null;
                if (window.markSelfAction && newCommentId) window.markSelfAction(newCommentId);
                await this._refreshCommentsSection(postId, newCommentId);
            } else {
                showToast(data.message || 'Failed to post reply.', 'error');
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = prevText;
                }
            }
        } catch (err) {
            showToast(err.message || 'Failed to post reply.', 'error');
            if (btn) {
                btn.disabled = false;
                btn.textContent = prevText;
            }
        }
    },

    /* ── Top-level Post Comment Handler ── */
    async submitComment(postId) {
        const textEl = document.getElementById('drawer-new-comment-text');
        const content = textEl ? textEl.value.trim() : '';
        const commentImages = this.currentCommentImages || [];

        if (!content && commentImages.length === 0) {
            showToast('Please enter a comment or attach at least one photo.', 'warning');
            return;
        }

        const btn = document.getElementById('drawer-new-comment-submit');
        const prevBtnHTML = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Posting...';
        }

        const payload = {
            content: content,
            parent_id: null,
            is_anonymous: false,
            images: commentImages
        };

        try {
            const data = await API.post(`/api/forum/posts/${postId}/comments`, payload);

            if (data.success) {
                showToast('Comment posted successfully!', 'success');
                if (textEl) textEl.value = '';
                this.currentCommentImages = [];
                this._renderCommentThumbs();
                const newCommentId = data.comment ? (data.comment.comment_id || data.comment.id) : null;
                if (window.markSelfAction && newCommentId) window.markSelfAction(newCommentId);
                await this._refreshCommentsSection(postId, newCommentId);
            } else {
                showToast(data.message || 'Failed to post comment', 'error');
            }
        } catch (err) {
            showToast(err.message || 'Failed to post comment', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = prevBtnHTML;
            }
        }
    },

    clearReplyTarget() {
        this.closeAllInlineReplies();
    },

    setReplyTarget(commentId, authorName) {
        this.openInlineReply(commentId, authorName);
    },

    toggleReplyForm(commentId, authorName = null) {
        this.openInlineReply(commentId, authorName || 'Comment');
    },

    async submitReply(postId, parentId) {
        await this.submitInlineReply(postId, parentId);
    },

    async moderateComment(commentId, targetStatus) {
        const willHide = targetStatus ? (targetStatus === 'hidden') : true;
        const confirmed = await showConfirmModal(
            willHide ? "Are you sure you want to hide this comment?" : "Are you sure you want to unhide (restore) this comment?",
            willHide ? "Hide Comment" : "Unhide Comment",
            willHide ? "Hide" : "Unhide"
        );
        if (!confirmed) return;

        if (window.markSelfAction) window.markSelfAction(commentId);

        try {
            const data = await API.patch(`/api/forum/comments/${commentId}/moderate`, { status: willHide ? 'hidden' : 'active' });
            if (data.success) {
                showToast(data.message, 'success');
                if (this.currentPostId) {
                    await this._refreshCommentsSection(this.currentPostId);
                }
            }
        } catch (err) {
            showToast(err.message || 'Failed to moderate comment', 'error');
        }
    },

    filterPosts() {
        const search = (document.getElementById('forum-search-input')?.value || '').toLowerCase();
        const categoryFilter = document.getElementById('forum-category-filter')?.value || '';
        const statusFilter = document.getElementById('forum-status-filter')?.value || '';

        const filtered = this.allPosts.filter(p => {
            const rawId = String(p.post_id || p.id || '').toLowerCase();
            const formattedId = ForumModule.formatForumId(p.post_id || p.id).toLowerCase();
            const matchesSearch = !search ||
                rawId.includes(search) ||
                formattedId.includes(search) ||
                (p.title && p.title.toLowerCase().includes(search)) ||
                (p.content && p.content.toLowerCase().includes(search)) ||
                (p.author_name && p.author_name.toLowerCase().includes(search));
            const pCat = String(p.category || '').trim().toLowerCase();
            const fCat = String(categoryFilter || '').trim().toLowerCase();
            const matchesCategory = !fCat ||
                pCat === fCat ||
                (fCat === 'announcements' && pCat === 'announcement') ||
                (fCat === 'general & campus life' && (pCat === 'general' || pCat === 'campus life')) ||
                (fCat === 'events & student activities' && (pCat === 'events' || pCat === 'clubs & societies'));
            const matchesStatus = !statusFilter || p.status === statusFilter;
            return matchesSearch && matchesCategory && matchesStatus;
        });

        this.renderPostsList(filtered);
    },

    clearFilters() {
        const s = document.getElementById('forum-search-input');
        const c = document.getElementById('forum-category-filter');
        const st = document.getElementById('forum-status-filter');
        if (s) s.value = '';
        if (c) c.value = '';
        if (st) st.value = '';
        this.filterPosts();
    },

    openCreateModal() {
        const modal = document.getElementById('announcement-create-modal');
        if (!modal) return;
        const role = AuthManager.currentUser ? AuthManager.currentUser.role : 'Super Admin';
        const isOfficial = role === 'Super Admin' || role === 'Admin';
        const note = document.getElementById('create-post-category-note');
        if (note) {
            note.textContent = isOfficial
                ? 'Category will be automatically set to Announcement (official notice).'
                : 'Category will be automatically set to Academic.';
        }
        modal.classList.add('active');
    },

    closeCreateModal() {
        const modal = document.getElementById('announcement-create-modal');
        if (modal) modal.classList.remove('active');
        this.removeImage();
    },

    _compressImageFile(file, maxWidth = 1024, maxHeight = 1024, quality = 0.82) {
        return new Promise((resolve) => {
            if (!file || !file.type.match(/image.*/)) {
                resolve(null);
                return;
            }
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    let w = img.width;
                    let h = img.height;
                    if (w > maxWidth || h > maxHeight) {
                        if (w > h) {
                            h = Math.round((h * maxWidth) / w);
                            w = maxWidth;
                        } else {
                            w = Math.round((w * maxHeight) / h);
                            h = maxHeight;
                        }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    const compressed = canvas.toDataURL('image/jpeg', quality);
                    resolve(compressed);
                };
                img.onerror = () => resolve(e.target.result);
                img.src = e.target.result;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
        });
    },

    async handleImagePreview(event) {
        const files = Array.from(event.target.files || []);
        if (!files.length) return;

        this.currentImagesData = this.currentImagesData || [];

        for (const file of files) {
            try {
                const base64 = await this._compressImageFile(file);
                if (base64) {
                    this.currentImagesData.push(base64);
                }
            } catch (err) {}
        }
        this._renderCreateThumbs();
    },

    _renderCreateThumbs() {
        const thumbsList = document.getElementById('create-post-thumbs-list');
        const countEl = document.getElementById('create-post-images-count');
        const previewWrap = document.getElementById('create-post-image-preview');

        if (!this.currentImagesData || this.currentImagesData.length === 0) {
            if (previewWrap) previewWrap.style.display = 'none';
            return;
        }

        if (previewWrap) previewWrap.style.display = 'block';
        if (countEl) countEl.textContent = `${this.currentImagesData.length} photo(s) selected`;

        if (thumbsList) {
            thumbsList.innerHTML = this.currentImagesData.map((dataUri, idx) => `
                <div class="create-post-thumb-card">
                    <img src="${dataUri}" alt="Thumbnail">
                    <button type="button" class="remove-btn" onclick="ForumModule.removeSingleImage(${idx})" title="Remove photo">&times;</button>
                </div>
            `).join('');
        }
    },

    removeSingleImage(index) {
        if (this.currentImagesData && index >= 0 && index < this.currentImagesData.length) {
            this.currentImagesData.splice(index, 1);
            this._renderCreateThumbs();
        }
    },

    removeImage(e) {
        if (e) e.stopPropagation();
        const imgInput = document.getElementById('create-post-image');
        if (imgInput) imgInput.value = '';
        this.currentImagesData = [];
        this._renderCreateThumbs();
    },

    async handleCommentPhotos(event) {
        const files = Array.from(event.target.files || []);
        if (!files.length) return;
        this.currentCommentImages = this.currentCommentImages || [];
        for (const file of files) {
            try {
                const b64 = await this._compressImageFile(file);
                if (b64) this.currentCommentImages.push(b64);
            } catch (err) {}
        }
        event.target.value = '';
        this._renderCommentThumbs();
    },

    _renderCommentThumbs() {
        const container = document.getElementById('drawer-comment-preview-strip');
        const thumbsList = document.getElementById('drawer-comment-thumbs-list');
        if (!container || !thumbsList) return;
        if (!this.currentCommentImages || this.currentCommentImages.length === 0) {
            container.style.display = 'none';
            thumbsList.innerHTML = '';
            return;
        }
        container.style.display = 'block';
        thumbsList.innerHTML = this.currentCommentImages.map((dataUri, idx) => `
            <div class="comment-thumb-card">
                <img src="${dataUri}" alt="Photo ${idx + 1}">
                <button type="button" class="remove-btn" onclick="ForumModule.removeCommentPhoto(${idx})" title="Remove photo">&times;</button>
            </div>
        `).join('');
    },

    removeCommentPhoto(index) {
        if (this.currentCommentImages && index >= 0 && index < this.currentCommentImages.length) {
            this.currentCommentImages.splice(index, 1);
            this._renderCommentThumbs();
        }
    },

    async handleReplyPhotos(event, commentId) {
        const files = Array.from(event.target.files || []);
        if (!files.length) return;
        this.currentReplyImages = this.currentReplyImages || {};
        this.currentReplyImages[commentId] = this.currentReplyImages[commentId] || [];
        for (const file of files) {
            try {
                const b64 = await this._compressImageFile(file);
                if (b64) this.currentReplyImages[commentId].push(b64);
            } catch (err) {}
        }
        event.target.value = '';
        this._renderReplyThumbs(commentId);
    },

    _renderReplyThumbs(commentId) {
        const container = document.getElementById(`inline-reply-preview-${commentId}`);
        const thumbsList = document.getElementById(`inline-reply-thumbs-${commentId}`);
        if (!container || !thumbsList) return;
        const imgs = (this.currentReplyImages && this.currentReplyImages[commentId]) || [];
        if (imgs.length === 0) {
            container.style.display = 'none';
            thumbsList.innerHTML = '';
            return;
        }
        container.style.display = 'block';
        thumbsList.innerHTML = imgs.map((dataUri, idx) => `
            <div class="comment-thumb-card">
                <img src="${dataUri}" alt="Photo ${idx + 1}">
                <button type="button" class="remove-btn" onclick="ForumModule.removeReplyPhoto('${commentId}', ${idx})" title="Remove photo">&times;</button>
            </div>
        `).join('');
    },

    removeReplyPhoto(commentId, index) {
        if (this.currentReplyImages && this.currentReplyImages[commentId]) {
            this.currentReplyImages[commentId].splice(index, 1);
            this._renderReplyThumbs(commentId);
        }
    },

    async saveAnnouncement(e) {
        e.preventDefault();
        const title = document.getElementById('create-post-title').value;
        const content = document.getElementById('create-post-content').value;
        const userRole = AuthManager.currentUser ? AuthManager.currentUser.role : 'Super Admin';
        const userName = AuthManager.currentUser ? AuthManager.currentUser.name : 'System Administrator';
        const userId = AuthManager.currentUser ? (AuthManager.currentUser.user_id || AuthManager.currentUser.id) : null;

        try {
            const data = await API.post('/api/forum/posts', {
                title: title,
                content: content,
                is_anonymous: false,
                images: this.currentImagesData || [],
                image_url: (this.currentImagesData && this.currentImagesData[0]) || null,
                user_role: userRole,
                author_name: userName,
                author_id: userId
            });

            if (data.success) {
                showToast(data.message || 'Announcement created successfully!', 'success');
                this.closeCreateModal();
                const newPostId = data.post ? (data.post.post_id || data.post.id) : null;
                if (window.markSelfAction && newPostId) window.markSelfAction(newPostId);
                if (data.post) {
                    this.allPosts.unshift(data.post);
                    const scrollY = window.scrollY || document.documentElement.scrollTop;
                    this.filterPosts();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                } else {
                    this.loadPosts();
                }
            }
        } catch (err) {
            showToast(err.message || 'Failed to create announcement', 'error');
        }
    },

    async moderatePost(postId, targetStatus) {
        const post = this.allPosts.find(p => (p.post_id || p.id) === postId);
        const willHide = targetStatus ? (targetStatus === 'hidden') : (!post || post.status === 'active');
        const confirmed = await showConfirmModal(
            willHide ? "Are you sure you want to hide this forum post? It will be hidden from users." : "Are you sure you want to unhide (restore) this forum post?",
            willHide ? "Hide Forum Post" : "Unhide Forum Post",
            willHide ? "Hide" : "Unhide"
        );
        if (!confirmed) return;

        if (window.markSelfAction) window.markSelfAction(postId);

        try {
            const data = await API.patch(`/api/forum/posts/${postId}/moderate`, { status: willHide ? 'hidden' : 'active' });
            if (data.success) {
                showToast(data.message, 'success');

                // Immediate in-place update for current Admin (zero flicker, preserve scroll & filters)
                const targetPost = this.allPosts.find(p => (p.post_id || p.id) === postId);
                if (targetPost) {
                    targetPost.status = willHide ? 'hidden' : 'active';
                }
                const scrollY = window.scrollY || document.documentElement.scrollTop;
                this.filterPosts();
                this.updateStats();
                window.scrollTo({ top: scrollY, behavior: 'instant' });

                if (this.currentPostId === postId) {
                    this.openPostDetail(postId, true);
                }
            }
        } catch (err) {
            showToast(err.message || 'Failed to moderate post', 'error');
        }
    },

    /* ── Medium In-Page Image Preview Modal Handlers ── */
    openPostImage(index = 0) {
        if (!this.currentDrawerPostImages || this.currentDrawerPostImages.length === 0) return;
        this.openImageModal(this.currentDrawerPostImages[index] || this.currentDrawerPostImages[0], this.currentDrawerPostImages);
    },

    /* ── Comment image opener — passes full image list for modal navigation ── */
    openCommentImage(commentId, index = 0, directSrc = null) {
        let imgs = [];
        const track = document.getElementById(`comment-carousel-${commentId}-track`) ||
                      document.querySelector(`#comment-carousel-${commentId} .img-carousel-track`);
        if (track) {
            imgs = Array.from(track.querySelectorAll('img')).map(el => el.src).filter(Boolean);
        }
        if (imgs.length === 0 && directSrc) {
            imgs = [directSrc];
        }
        if (imgs.length === 0) return;
        const targetImg = (index >= 0 && index < imgs.length) ? imgs[index] : imgs[0];
        this.openImageModal(targetImg, imgs);
    },

    /* ── Horizontal carousel scroll (post & comment strips) ── */
    scrollCarousel(wrapId, direction) {
        const track = document.getElementById(`${wrapId}-track`);
        if (!track) return;
        // Scroll by one item width (item + gap)
        const item = track.querySelector('.img-carousel-item, .img-carousel-item-sm');
        const scrollAmt = item ? (item.offsetWidth + 12) * 3 : 260;
        track.scrollBy({ left: direction * scrollAmt, behavior: 'smooth' });
    },

    openImageModal(imgSrc, imagesList = []) {
        const modal = document.getElementById('image-preview-modal');
        if (!modal) return;

        this.modalImages = (imagesList && imagesList.length > 0) ? imagesList : [imgSrc];
        const idx = this.modalImages.indexOf(imgSrc);
        this.modalImageIndex = idx >= 0 ? idx : 0;

        this._updateModalImageDisplay();
        modal.classList.add('open');
    },

    _updateModalImageDisplay() {
        const imgEl = document.getElementById('image-modal-img');
        const counterEl = document.getElementById('image-modal-counter');
        const prevBtn = document.getElementById('image-modal-prev-btn');
        const nextBtn = document.getElementById('image-modal-next-btn');

        if (!imgEl) return;
        const currentSrc = this.modalImages[this.modalImageIndex] || '';
        imgEl.src = currentSrc;

        if (this.modalImages.length > 1) {
            if (counterEl) {
                counterEl.style.display = 'inline-block';
                counterEl.textContent = `${this.modalImageIndex + 1} / ${this.modalImages.length}`;
            }
            if (prevBtn) prevBtn.style.display = 'flex';
            if (nextBtn) nextBtn.style.display = 'flex';
        } else {
            if (counterEl) counterEl.style.display = 'none';
            if (prevBtn) prevBtn.style.display = 'none';
            if (nextBtn) nextBtn.style.display = 'none';
        }
    },

    prevModalImage() {
        if (!this.modalImages || this.modalImages.length <= 1) return;
        this.modalImageIndex = (this.modalImageIndex - 1 + this.modalImages.length) % this.modalImages.length;
        this._updateModalImageDisplay();
    },

    nextModalImage() {
        if (!this.modalImages || this.modalImages.length <= 1) return;
        this.modalImageIndex = (this.modalImageIndex + 1) % this.modalImages.length;
        this._updateModalImageDisplay();
    },

    closeImageModal() {
        const modal = document.getElementById('image-preview-modal');
        if (modal) modal.classList.remove('open');
        this.modalImages = [];
        this.modalImageIndex = 0;
    }
};

// Global keyboard shortcut support for Image Preview Modal
document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('image-preview-modal');
    if (modal && modal.classList.contains('open')) {
        if (e.key === 'Escape') ForumModule.closeImageModal();
        if (e.key === 'ArrowLeft') ForumModule.prevModalImage();
        if (e.key === 'ArrowRight') ForumModule.nextModalImage();
    }
});
