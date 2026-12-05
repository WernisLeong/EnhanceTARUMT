const LostFoundModule = {
    allItems: [],
    sortCol: null,
    sortDir: 'asc',
    currentImagesData: [],
    modalImages: [],
    modalImageIndex: 0,

    formatLFId(id) {
        if (!id) return '';
        const sid = String(id);
        return sid.startsWith('LF') ? sid : 'LF' + sid.padStart(8, '0');
    },

    getStatusBadge(status) {
        const raw = String(status || 'Pending').trim();
        const norm = raw.toLowerCase().replace(/[_\s-]+/g, ' ').trim();

        let badgeStyle = '';
        let label = raw;

        if (norm.includes('owner')) {
            // Potential Owner Match -> Glowing Violet / Purple Tag Design
            badgeStyle = 'background: rgba(168, 85, 247, 0.18); color: #d8b4fe; border: 1px solid rgba(168, 85, 247, 0.55); box-shadow: 0 0 10px rgba(168, 85, 247, 0.25);';
            label = 'Potential Owner Match';
        } else if (norm.includes('potential') || norm.includes('high match') || norm.includes('moderate match')) {
            // Potential Match -> Glowing Cyan / Sky Tag Design
            badgeStyle = 'background: rgba(6, 182, 212, 0.18); color: #38bdf8; border: 1px solid rgba(6, 182, 212, 0.55); box-shadow: 0 0 10px rgba(6, 182, 212, 0.25);';
            label = norm.includes('high') ? 'High Match' : (norm.includes('moderate') ? 'Moderate Match' : 'Potential Match');
        } else if (norm === 'pending') {
            // Pending -> Glowing Amber Tag Design
            badgeStyle = 'background: rgba(245, 158, 11, 0.18); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.55); box-shadow: 0 0 10px rgba(245, 158, 11, 0.25);';
            label = 'Pending';
        } else if (norm === 'matched') {
            // Matched -> Indigo Tag Design
            badgeStyle = 'background: rgba(99, 102, 241, 0.18); color: #a5b4fc; border: 1px solid rgba(99, 102, 241, 0.55); box-shadow: 0 0 10px rgba(99, 102, 241, 0.2);';
            label = 'Matched';
        } else if (norm === 'claimed' || norm === 'confirmed') {
            // Claimed / Confirmed -> Emerald Tag Design
            badgeStyle = 'background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.55); box-shadow: 0 0 10px rgba(16, 185, 129, 0.2);';
            label = norm === 'claimed' ? 'Claimed' : 'Confirmed';
        } else if (norm === 'dismissed' || norm === 'rejected') {
            // Dismissed -> Rose Tag Design
            badgeStyle = 'background: rgba(244, 63, 94, 0.18); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.55); box-shadow: 0 0 10px rgba(244, 63, 94, 0.2);';
            label = 'Dismissed';
        } else {
            badgeStyle = 'background: rgba(100, 116, 139, 0.18); color: #cbd5e1; border: 1px solid rgba(100, 116, 139, 0.4);';
            label = raw;
        }

        return `<span class="badge lf-status-tag" style="${badgeStyle} font-size: 0.76rem; font-weight: 600; letter-spacing: 0.2px; padding: 4px 12px; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; text-align: center; white-space: nowrap;">${label}</span>`;
    },

    _isImgValid(url) {
        if (!url || typeof url !== 'string') return false;
        const clean = url.trim();
        // Discard 1x1 base64 green dummy pixel or any short dummy base64
        if (clean.includes('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ')) return false;
        if (clean.includes('photo-1584905066893-7d5c142ba4e1')) return false;
        if (clean.startsWith('data:image/') && clean.length < 250) return false;
        return (
            clean.startsWith('http://') ||
            clean.startsWith('https://') ||
            (clean.startsWith('data:image/') && clean.length >= 250)
        );
    },

    getValidImages(item) {
        if (!item) return [];
        const result = [];
        if (Array.isArray(item.images)) {
            item.images.forEach(img => {
                const url = typeof img === 'string' ? img : (img && img.image_url);
                if (this._isImgValid(url)) result.push(url);
            });
        }

        if (result.length === 0 && item.image_url && this._isImgValid(item.image_url)) {
            result.push(item.image_url);
        }
        return result;
    },

    scrollCarousel(wrapId, direction) {
        const track = document.getElementById(`${wrapId}-track`);
        if (!track) return;
        const item = track.querySelector('.img-carousel-item, .lf-carousel-image');
        const scrollAmt = item ? (item.offsetWidth + 8) : 160;
        track.scrollBy({ left: direction * scrollAmt, behavior: 'smooth' });
    },

    _imageCache: {},
    _carouselIndices: {},

    registerImages(key, images) {
        this._imageCache[key] = (images && Array.isArray(images)) ? images : [];
        return key;
    },

    openCachedImage(key, index = 0) {
        const list = this._imageCache[key] || [];
        if (!list.length) return;
        this.openImageModal(list[index] || list[0], list);
    },

    stepCarousel(carouselId, cacheKey, delta) {
        const list = this._imageCache[cacheKey] || [];
        if (!list || list.length <= 1) return;
        this._carouselIndices = this._carouselIndices || {};
        let cur = this._carouselIndices[carouselId] || 0;
        cur = (cur + delta + list.length) % list.length;
        this._carouselIndices[carouselId] = cur;

        const imgEl = document.getElementById(`${carouselId}-img`);
        const counterEl = document.getElementById(`${carouselId}-counter`);
        if (imgEl) {
            imgEl.style.opacity = '0.35';
            setTimeout(() => {
                imgEl.src = list[cur] || '';
                imgEl.style.opacity = '1';
            }, 60);
        }
        if (counterEl) {
            counterEl.textContent = `${cur + 1} / ${list.length}`;
        }
    },

    openActiveCarouselImage(carouselId, cacheKey) {
        const list = this._imageCache[cacheKey] || [];
        const idx = (this._carouselIndices && this._carouselIndices[carouselId]) || 0;
        this.openCachedImage(cacheKey, idx);
    },

    openImageModal(imgSrc, imagesList = []) {
        if (!this._isImgValid(imgSrc)) return;
        const modal = document.getElementById('lf-image-preview-modal');
        if (!modal) return;
        this.modalImages = (imagesList && imagesList.length > 0) ? imagesList.filter(u => this._isImgValid(u)) : [imgSrc];
        if (this.modalImages.length === 0) return;
        const idx = this.modalImages.indexOf(imgSrc);
        this.modalImageIndex = idx >= 0 ? idx : 0;
        this._updateModalDisplay();
        modal.classList.add('open');
    },

    _updateModalDisplay() {
        const imgEl = document.getElementById('lf-modal-img');
        const counterEl = document.getElementById('lf-modal-counter');
        const prevBtn = document.getElementById('lf-modal-prev-btn');
        const nextBtn = document.getElementById('lf-modal-next-btn');
        if (!imgEl) return;
        imgEl.src = this.modalImages[this.modalImageIndex] || '';
        if (this.modalImages.length > 1) {
            if (counterEl) { counterEl.style.display = 'inline-block'; counterEl.textContent = `${this.modalImageIndex + 1} / ${this.modalImages.length}`; }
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
        this._updateModalDisplay();
    },

    nextModalImage() {
        if (!this.modalImages || this.modalImages.length <= 1) return;
        this.modalImageIndex = (this.modalImageIndex + 1) % this.modalImages.length;
        this._updateModalDisplay();
    },

    closeImageModal() {
        const modal = document.getElementById('lf-image-preview-modal');
        if (modal) modal.classList.remove('open');
        this.modalImages = [];
        this.modalImageIndex = 0;
    },

    openItemImage(itemId, index = 0) {
        const track = document.getElementById(`lf-carousel-${itemId}-track`);
        if (!track) return;
        const imgs = Array.from(track.querySelectorAll('img')).map(el => el.src).filter(Boolean);
        if (imgs.length === 0) return;
        this.openImageModal(imgs[index] || imgs[0], imgs);
    },

    _renderCarousel(item, carouselId) {
        const images = this.getValidImages(item);
        const cacheKey = this.registerImages(carouselId, images);
        // Reset carousel index to 0 for fresh render
        this._carouselIndices[carouselId] = 0;

        const noImagesHtml = `
            <div style="width:100%;height:180px;background:rgba(15,23,42,0.5);border-radius:8px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:1px dashed rgba(255,255,255,0.15);">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="rgba(148,163,184,0.5)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                <span style="color:rgba(148,163,184,0.6);font-size:0.8rem;letter-spacing:0.03em;">No Images</span>
            </div>`;

        if (images.length === 0) {
            return noImagesHtml;
        }

        if (images.length === 1) {
            return `<div class="lf-single-img-wrap" onclick="LostFoundModule.openCachedImage('${cacheKey}', 0)">
                        <img id="${carouselId}-img" src="${images[0]}" alt="Item photo" class="lf-single-img" onerror="this.style.display='none';">
                    </div>`;
        }

        // Multi-image: single-image viewer with ◀ ▶ navigation
        return `
        <div class="lf-single-img-wrap" id="${carouselId}">
            <img id="${carouselId}-img" src="${images[0]}" alt="Item photo 1 of ${images.length}" class="lf-single-img" onclick="LostFoundModule.openActiveCarouselImage('${carouselId}', '${cacheKey}')" onerror="this.style.display='none';">
            <button class="lf-img-nav-btn lf-img-nav-prev" onclick="event.stopPropagation(); LostFoundModule.stepCarousel('${carouselId}', '${cacheKey}', -1)" title="Previous">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <button class="lf-img-nav-btn lf-img-nav-next" onclick="event.stopPropagation(); LostFoundModule.stepCarousel('${carouselId}', '${cacheKey}', 1)" title="Next">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
            <span id="${carouselId}-counter" class="lf-img-counter">1 / ${images.length}</span>
        </div>`;
    },

    _loadingPromise: null,

    async loadData(forceRefresh = false) {
        console.log('[LostFound] loadData() called, _loadingPromise:', this._loadingPromise);
        if (this._loadingPromise && !forceRefresh) return this._loadingPromise;
        if (forceRefresh) this._loadingPromise = null;
        this._loadingPromise = (async () => {
            try {
                const res = await API.get('/api/lost-found/items');
                // Guard: API may return undefined if 401/403 was handled by API layer
                if (!res) {
                    console.warn('[LostFound] loadData: API returned undefined (likely 401/403 handled)');
                    this.renderItemsTable([]);
                    return;
                }
                console.log('[LostFound] API response success:', res.success, 'items:', (res.items||[]).length);
                if (res.success) {
                    this.allItems = res.items || [];
                    const scrollY = window.scrollY || document.documentElement.scrollTop;
                    this.filterItems();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                } else {
                    console.warn('[LostFound] API returned success=false:', res.message);
                    this.renderItemsTable([]);
                }
            } catch (err) {
                console.error('[LostFound] loadData error:', err);
                if (typeof showToast === 'function') showToast(err.message || 'Failed to load Lost & Found data', 'error');
            } finally {
                this._loadingPromise = null;
            }
        })();
        return this._loadingPromise;
    },

    updateStats() {
        const items = (this.allItems || []).filter(i => String(i.status || '').toLowerCase().trim() !== 'deleted');
        const todayStr = (() => {
            const now = new Date();
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, '0');
            const d = String(now.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        })();
        const isTodayDate = (val) => {
            if (!val) return false;
            const s = String(val).trim();
            if (s.startsWith(todayStr)) return true;
            // Fallback for ISO/RFC date strings
            if (s.length >= 10 && s.slice(0, 10) === todayStr) return true;
            const parsed = new Date(s);
            if (!isNaN(parsed.getTime())) {
                const py = parsed.getFullYear();
                const pm = String(parsed.getMonth() + 1).padStart(2, '0');
                const pd = String(parsed.getDate()).padStart(2, '0');
                if (`${py}-${pm}-${pd}` === todayStr) return true;
            }
            return false;
        };
        const isItemToday = (i) => isTodayDate(i.date_reported) || isTodayDate(i.created_at);
        const isMatchedToday = (i) => isTodayDate(i.updated_at) || isTodayDate(i.date_reported) || isTodayDate(i.created_at);

        // Today's totals (case-insensitive to support both MySQL 'Lost'/'Found' and mobile 'lost'/'found')
        const total = items.filter(i => isItemToday(i)).length;
        const lost = items.filter(i => String(i.item_type || '').toLowerCase().trim() === 'lost' && isItemToday(i)).length;
        const found = items.filter(i => String(i.item_type || '').toLowerCase().trim() === 'found' && isItemToday(i)).length;
        const matched = items.filter(i => String(i.status || '').toLowerCase().trim() === 'matched' && isMatchedToday(i)).length;

        const el = id => document.getElementById(id);
        if (el('lf-kpi-total')) el('lf-kpi-total').textContent = total;
        if (el('lf-kpi-lost')) el('lf-kpi-lost').textContent = lost;
        if (el('lf-kpi-found')) el('lf-kpi-found').textContent = found;
        if (el('lf-kpi-matched')) el('lf-kpi-matched').textContent = matched;
    },

    renderItemsTable(items) {
        const tbody = document.getElementById('lostfound-table-body');
        if (!tbody) return;

        if (items.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: var(--text-muted);">No records found.</td></tr>`;
            return;
        }

        tbody.innerHTML = items.map(item => {
            const itemId = item.item_id || item.id;
            const isLost = String(item.item_type || '').toLowerCase().trim() === 'lost';
            const displayType = isLost ? 'Lost' : (String(item.item_type || '').toLowerCase().trim() === 'found' ? 'Found' : (item.item_type || 'N/A'));
            return `
            <tr>
                <td><strong style="font-family: monospace;">${LostFoundModule.formatLFId(itemId)}</strong></td>
                <td>
                    <span class="badge ${isLost ? 'badge-hidden' : 'badge-active'}">${displayType}</span>
                </td>
                <td>
                    <div style="font-weight: 600;">${escapeHtml(item.title)}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(item.category)}</div>
                </td>
                <td>${escapeHtml(item.location)}</td>
                <td>${escapeHtml(item.date_reported)}</td>
                <td>
                    ${LostFoundModule.getStatusBadge(item.status)}
                </td>
                <td>
                    <button class="btn btn-secondary" onclick="LostFoundModule.openItemDetailModal('${itemId}')">View Details</button>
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
        document.querySelectorAll('.lf-sort-icon').forEach(el => {
            el.classList.remove('sorted-active', 'sort-asc', 'sort-desc');
            if (el.parentElement) el.parentElement.classList.remove('sorted-active');
        });
        const activeEl = document.getElementById(`lf-sort-${col}`);
        if (activeEl) {
            activeEl.classList.add('sorted-active', this.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
            if (activeEl.parentElement) activeEl.parentElement.classList.add('sorted-active');
        }
        this.filterItems();
    },

    filterItems() {
        const search = (document.getElementById('lf-search-input')?.value || '').toLowerCase().trim();
        const typeFilter = (document.getElementById('lf-type-filter')?.value || '').toLowerCase().trim();
        const statusFilter = (document.getElementById('lf-status-filter')?.value || '').toLowerCase().trim();

        const filtered = (this.allItems || []).filter(item => {
            const rawId = String(item.item_id || item.id || '').toLowerCase();
            const formattedId = LostFoundModule.formatLFId(item.item_id || item.id).toLowerCase();
            const matchesSearch = !search ||
                rawId.includes(search) ||
                formattedId.includes(search) ||
                (item.title && item.title.toLowerCase().includes(search)) ||
                (item.location && item.location.toLowerCase().includes(search)) ||
                (item.category && item.category.toLowerCase().includes(search));
            const matchesType = !typeFilter || String(item.item_type || '').toLowerCase().trim() === typeFilter;
            const normItemStatus = String(item.status || '').toLowerCase().replace(/[_\s-]+/g, ' ').trim();
            const normFilterStatus = statusFilter.replace(/[_\s-]+/g, ' ').trim();
            const matchesStatus = !normFilterStatus || normItemStatus === normFilterStatus;
            return matchesSearch && matchesType && matchesStatus;
        });

        if (this.sortCol) {
            const col = this.sortCol;
            const dir = this.sortDir === 'asc' ? 1 : -1;
            filtered.sort((a, b) => {
                let av = a[col] != null ? a[col] : (col === 'item_id' ? a.id : '');
                let bv = b[col] != null ? b[col] : (col === 'item_id' ? b.id : '');
                if (typeof av === 'string') av = av.toLowerCase();
                if (typeof bv === 'string') bv = bv.toLowerCase();
                return av < bv ? -dir : av > bv ? dir : 0;
            });
        } else {
            // Default: sort by Item ID descending (newest ID on top)
            filtered.sort((a, b) => {
                const av = LostFoundModule.formatLFId(a.item_id || a.id).toLowerCase();
                const bv = LostFoundModule.formatLFId(b.item_id || b.id).toLowerCase();
                return bv.localeCompare(av, undefined, { numeric: true });
            });
        }

        this.renderItemsTable(filtered);
    },

    clearFilters() {
        const s = document.getElementById('lf-search-input');
        const t = document.getElementById('lf-type-filter');
        const st = document.getElementById('lf-status-filter');
        if (s) s.value = '';
        if (t) t.value = '';
        if (st) st.value = '';
        this.filterItems();
    },

    async openItemDetailModal(itemId) {
        // Immediately ensure AI matching and matched counterpart boxes are hidden to avoid any flashing
        const aiSection = document.getElementById('item-ai-matches-section');
        if (aiSection) {
            aiSection.style.setProperty('display', 'none', 'important');
            aiSection.style.display = 'none';
        }
        const matchedContainer = document.getElementById('item-matched-container');
        if (matchedContainer) matchedContainer.style.display = 'none';
        const photoHint = document.getElementById('item-detail-photo-hint');
        if (photoHint) photoHint.style.display = 'none';

        // Normalize ID: support LF00000048 or raw number 48
        const normalizeId = (id) => {
            const s = String(id || '').trim();
            if (!s) return s;
            // If purely numeric, pad to LF format
            if (/^\d+$/.test(s)) return `LF${parseInt(s).toString().padStart(8, '0')}`;
            return s;
        };
        const normalizedId = normalizeId(itemId);

        let item = this.allItems.find(i => {
            const iid = normalizeId(i.item_id || i.id);
            return iid === normalizedId || String(i.item_id || i.id) === String(itemId);
        });

        // Fallback: match by title if itemId was passed as a title string
        if (!item && this.allItems) {
            const searchStr = String(itemId).trim().toLowerCase();
            item = this.allItems.find(i => i.title && i.title.toLowerCase() === searchStr);
        }

        // If not found in cache, try fetching from API
        if (!item) {
            try {
                const res = await API.get(`/api/lost-found/items/${encodeURIComponent(itemId)}`);
                if (res && res.success && res.item) {
                    item = res.item;
                    // Also add to allItems cache for future use
                    if (this.allItems && !this.allItems.find(i => String(i.item_id || i.id) === String(item.item_id || item.id))) {
                        this.allItems.push(item);
                    }
                }
            } catch (err) {
                console.warn('[LostFound] openItemDetailModal: item not found:', itemId, err);
            }
        }

        if (!item) return;

        this.currentDetailItemId = item.item_id || item.id || itemId;
        const formattedDetailId = LostFoundModule.formatLFId(this.currentDetailItemId);
        const detailIdBadge = document.getElementById('item-detail-id-badge');
        if (detailIdBadge) detailIdBadge.textContent = formattedDetailId;
        const detailIdText = document.getElementById('item-detail-id');
        if (detailIdText) detailIdText.textContent = formattedDetailId;

        const isLostDetail = String(item.item_type || '').toLowerCase().trim() === 'lost';
        const isFoundDetail = String(item.item_type || '').toLowerCase().trim() === 'found';
        const displayDetailType = isLostDetail ? 'Lost' : (isFoundDetail ? 'Found' : (item.item_type || 'N/A'));

        document.getElementById('item-detail-type').textContent = displayDetailType;
        document.getElementById('item-detail-type').className = `badge ${isLostDetail ? 'badge-hidden' : 'badge-active'}`;
        document.getElementById('item-detail-title').textContent = item.title;
        document.getElementById('item-detail-category').textContent = item.category;
        document.getElementById('item-detail-location').textContent = item.location;
        document.getElementById('item-detail-date').textContent = item.date_reported;
        // Update date label based on item type
        const dateLabelEl = document.getElementById('item-detail-date-label');
        if (dateLabelEl) dateLabelEl.textContent = isFoundDetail ? 'Found Date:' : 'Lost Date:';
        const repName = item.reporter_name || item.user_name || 'Unknown';
        const repEmail = item.reporter_email || item.user_email || 'N/A';
        document.getElementById('item-detail-reporter').textContent = `${repName} (${repEmail})`;
        document.getElementById('item-detail-desc').textContent = item.description;

        const statusBadgeContainer = document.getElementById('item-detail-status-badge');
        if (statusBadgeContainer) {
            statusBadgeContainer.outerHTML = `<span id="item-detail-status-badge">${LostFoundModule.getStatusBadge(item.status)}</span>`;
        }

        const modal = document.getElementById('item-detail-modal');
        if (modal) modal.classList.add('active');

        // If images not loaded yet for this item, fetch on demand
        if (!item.images || item.images.length === 0) {
            const carouselContainer = document.getElementById('item-detail-carousel');
            if (carouselContainer) {
                carouselContainer.innerHTML = `
                    <div style="width:100%;height:180px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.25);border-radius:8px;">
                        <span class="spinner-border" style="width:18px;height:18px;border-width:2px;display:inline-block;margin-right:8px;"></span>
                        <span style="font-size:0.82rem;color:var(--text-muted);">Loading item photo(s)...</span>
                    </div>`;
            }

            try {
                const res = await API.get(`/api/lost-found/items/${itemId}`);
                if (res.success && res.item) {
                    item.images = res.item.images || [];
                    item.image_url = res.item.image_url || '';
                    item.matched_item = res.item.matched_item || null;
                    item.matching_results = res.item.matching_results || [];
                }
            } catch (err) {
                console.warn("[LostFound] Could not load item details:", err);
            }
        }

        // Render multi-image carousel for item
        const carouselContainer = document.getElementById('item-detail-carousel');
        if (carouselContainer) {
            const carouselId = `lf-carousel-detail-${itemId}`;
            carouselContainer.innerHTML = this._renderCarousel(item, carouselId);
            const photoHint = document.getElementById('item-detail-photo-hint');
            if (photoHint) {
                const validImgs = this.getValidImages(item);
                photoHint.style.display = validImgs.length > 0 ? 'block' : 'none';
            }
        }

        // Keep legacy Matched Counterpart box hidden to prevent duplicate display —
        // all matched / potential match records are rendered once in the unified Match Results section below.
        if (matchedContainer) {
            matchedContainer.style.display = 'none';
        }

        // If item is Closed, DO NOT display Match Results box at all
        const isClosed = String(item.status || '').toLowerCase().trim() === 'closed';
        if (isClosed) {
            if (aiSection) {
                aiSection.style.setProperty('display', 'none', 'important');
                aiSection.style.display = 'none';
            }
        } else {
            if (aiSection) {
                aiSection.style.removeProperty('display');
                aiSection.style.display = 'block';
            }
            const rescanBtn = document.getElementById('btn-rescan-item-ai');
            if (rescanBtn) {
                const isPendingItem = String(item.status || '').toLowerCase().trim() === 'pending';
                rescanBtn.style.display = isPendingItem ? 'flex' : 'none';
            }
            this.loadDetailAiMatches(this.currentDetailItemId, item);
        }
    },

    async loadDetailAiMatches(itemId, localItem) {
        const aiSection = document.getElementById('item-ai-matches-section');
        if (localItem && String(localItem.status || '').toLowerCase().trim() === 'closed') {
            if (aiSection) {
                aiSection.style.setProperty('display', 'none', 'important');
                aiSection.style.display = 'none';
            }
            return;
        }

        const listContainer = document.getElementById('item-detail-ai-matches-list');
        const badge = document.getElementById('detail-ai-match-badge');
        if (!listContainer) return;

        if (badge) {
            badge.textContent = 'Loading...';
            badge.style.background = 'rgba(59, 130, 246, 0.2)';
            badge.style.color = '#93c5fd';
        }
        listContainer.innerHTML = `
            <div style="text-align:center; padding: 16px; color: var(--text-muted); font-size: 0.82rem;">
                <span class="spinner-border" style="width: 14px; height: 14px; display: inline-block; vertical-align: middle; margin-right: 6px;"></span>
                Loading match records...
            </div>`;

        try {
            const res = await API.get(`/api/lost-found/items/${itemId}`);
            if (res.success && res.item) {
                if (String(res.item.status || '').toLowerCase().trim() === 'closed') {
                    if (aiSection) {
                        aiSection.style.setProperty('display', 'none', 'important');
                        aiSection.style.display = 'none';
                    }
                    return;
                }
                const matches = res.item.matching_results || [];
                this.renderDetailAiMatches(matches, res.item);
            } else {
                throw new Error(res.message || 'Failed to fetch match records.');
            }
        } catch (err) {
            if (badge) {
                badge.textContent = 'Error';
                badge.style.background = 'rgba(239, 68, 68, 0.2)';
                badge.style.color = '#f87171';
            }
            listContainer.innerHTML = `
                <div style="text-align:center; color: #f87171; padding: 12px; font-size: 0.82rem;">
                    Failed to load match records: ${err.message || 'Network error'}
                </div>`;
        }
    },

    renderDetailAiMatches(matches, currentItem) {
        const listContainer = document.getElementById('item-detail-ai-matches-list');
        const badge = document.getElementById('detail-ai-match-badge');
        if (!listContainer) return;

        const defaultImg = 'https://images.unsplash.com/photo-1584905066893-7d5c142ba4e1?w=500';
        const isLostItem = currentItem && String(currentItem.item_type || '').toLowerCase().trim() === 'lost';
        const curStatusLow = String(currentItem?.status || '').toLowerCase().trim();
        const isFinalizedMatch = (curStatusLow === 'matched' || curStatusLow === 'claimed');

        // Show all stored matches (MySQL item_match_results + Firestore lost_found_matches)
        let allMatches = (matches || []);
        if (isFinalizedMatch && currentItem && currentItem.matched_item_id) {
            const linkedId = String(currentItem.matched_item_id).trim();
            const linkedOnly = allMatches.filter(m => String(m.counterpart_item_id || m.counterpart_item?.item_id || '').trim() === linkedId);
            if (linkedOnly.length > 0) allMatches = linkedOnly;
        }

        if (allMatches.length === 0) {
            if (badge) {
                badge.textContent = '0 Stored Matches';
                badge.style.background = 'rgba(100, 116, 139, 0.2)';
                badge.style.color = '#94a3b8';
            }
            const isPending = curStatusLow === 'pending';
            listContainer.innerHTML = `
                <div style="text-align: center; color: var(--text-muted); padding: 18px 12px; font-size: 0.82rem; line-height: 1.6;">
                    No stored matching records found.
                    ${isPending ? `<div style="margin-top: 6px; font-size: 0.75rem; color: #94a3b8;">Click <strong>"Run AI Scan"</strong> above to compare this item's photo against all pending posts.</div>` : ''}
                </div>`;
            return;
        }

        if (badge) {
            badge.textContent = isFinalizedMatch
                ? (curStatusLow === 'claimed' ? 'Claimed' : 'Matched')
                : `${allMatches.length} Match Record(s)`;
            badge.style.background = isFinalizedMatch ? 'rgba(99, 102, 241, 0.25)' : 'rgba(59, 130, 246, 0.25)';
            badge.style.color = isFinalizedMatch ? '#a5b4fc' : '#60a5fa';
        }

        listContainer.innerHTML = allMatches.map((m, idx) => {
            const counterpart = m.counterpart_item || {};
            const cpId = counterpart.item_id || counterpart.id || m.counterpart_item_id;
            const cpImages = this.getValidImages(counterpart);
            const cpImgSrc = cpImages.length > 0 ? cpImages[0] : (counterpart.image_url || defaultImg);
            const hasScore = (m.percentage_num != null) || (m.similarity_score != null);
            const pct = m.percentage_num != null ? m.percentage_num : (m.similarity_score != null ? Math.round(m.similarity_score * 100) : null);

            // For Matched/Claimed items, directly show "Match Result" without Potential Match / Potential Owner Match labels
            const matchRole = isFinalizedMatch
                ? 'Match Result'
                : (m.match_role || (isLostItem ? 'Potential Match' : 'Potential Owner Match'));
            const verdictLabel = isFinalizedMatch
                ? (curStatusLow === 'claimed' ? 'Claimed' : 'Matched')
                : (m.match_verdict || matchRole);

            // Color coding by role
            let colorTheme, bgBadge, borderBadge;
            if (isFinalizedMatch) {
                colorTheme = curStatusLow === 'claimed' ? '#34d399' : '#a5b4fc';
                bgBadge = curStatusLow === 'claimed' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(99, 102, 241, 0.18)';
                borderBadge = curStatusLow === 'claimed' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(99, 102, 241, 0.45)';
            } else if (matchRole === 'Potential Owner Match') {
                colorTheme = '#a78bfa'; // Purple for Owner Match
                bgBadge = 'rgba(167, 139, 250, 0.15)';
                borderBadge = 'rgba(167, 139, 250, 0.4)';
            } else if (hasScore && pct >= 80) {
                colorTheme = '#10b981'; // Green for high match
                bgBadge = 'rgba(16, 185, 129, 0.15)';
                borderBadge = 'rgba(16, 185, 129, 0.35)';
            } else if (hasScore && pct >= 65) {
                colorTheme = '#f59e0b'; // Amber for moderate
                bgBadge = 'rgba(245, 158, 11, 0.15)';
                borderBadge = 'rgba(245, 158, 11, 0.35)';
            } else {
                colorTheme = '#06b6d4'; // Cyan
                bgBadge = 'rgba(6, 182, 212, 0.15)';
                borderBadge = 'rgba(6, 182, 212, 0.35)';
            }

            const repName = counterpart.reporter_name || counterpart.user_name || 'Campus Member';
            const repEmail = counterpart.reporter_email || counterpart.user_email || 'N/A';
            const cpCacheKey = this.registerImages('cp_' + cpId + '_' + idx, cpImages);
            const counterpartStatus = counterpart.status || 'Unknown';
            const isPendingCounterpart = String(counterpartStatus).toLowerCase().trim() === 'pending';
            const cpIsLost = String(counterpart.item_type || '').toLowerCase().trim() === 'lost';
            const cpDisplayType = cpIsLost ? 'Lost' : (String(counterpart.item_type || '').toLowerCase().trim() === 'found' ? 'Found' : (counterpart.item_type || ''));
            const scoreBadgeText = hasScore ? `${pct}% Similarity &bull; ${verdictLabel}` : verdictLabel;
            const cardHeading = isFinalizedMatch ? matchRole : `#${m.rank || (idx + 1)} ${matchRole}`;

            return `
            <div style="background: rgba(30, 41, 59, 0.6); border: 1px solid var(--border-glass); border-radius: 8px; padding: 12px; margin-bottom: 10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
                    <div style="display:flex; align-items:center; gap: 8px; flex-wrap: wrap;">
                        <span style="font-weight: 700; color: ${colorTheme}; font-size: 0.9rem;">${cardHeading}</span>
                        <span class="badge" style="background:${bgBadge}; color:${colorTheme}; border:1px solid ${borderBadge}; font-weight:600; font-size: 0.72rem;">
                            ${scoreBadgeText}
                        </span>
                        <span class="badge ${cpIsLost ? 'badge-hidden' : 'badge-active'}" style="font-size: 0.7rem;">
                            ${cpDisplayType}
                        </span>
                        ${(!isPendingCounterpart && !isFinalizedMatch) ? `<span class="badge" style="background:rgba(100,116,139,0.2);color:#94a3b8;border:1px solid rgba(100,116,139,0.3);font-size:0.68rem;">${counterpartStatus}</span>` : ''}
                    </div>
                    <span style="font-family: monospace; font-size: 0.78rem; font-weight: 600; color: #38bdf8;">
                        ${this.formatLFId(cpId)}
                    </span>
                </div>

                <div style="display:grid; grid-template-columns: 80px 1fr; gap: 12px; align-items: start;">
                    <div style="cursor:pointer; border-radius: 6px; overflow:hidden; width:80px; height:80px; border:1px solid var(--border-glass); flex-shrink:0;" onclick="LostFoundModule.openCachedImage('${cpCacheKey}', 0)" title="Click to zoom image">
                        <img src="${cpImgSrc}" alt="Match Image" style="width:100%; height:100%; object-fit:cover;" onerror="this.src='${defaultImg}'">
                    </div>

                    <div style="font-size: 0.8rem; line-height: 1.45; color: var(--text-secondary);">
                        <div style="font-size: 0.92rem; font-weight: 600; color: var(--text-primary); margin-bottom: 2px;">
                            ${counterpart.title || 'Untitled Post'}
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap: 8px; margin-bottom: 4px; font-size: 0.75rem;">
                            <span><strong>Category:</strong> ${counterpart.category || 'General'}</span>
                            <span>&bull;</span>
                            <span><strong>Location:</strong> ${counterpart.location || 'Campus'}</span>
                            <span>&bull;</span>
                            <span><strong>Date:</strong> ${counterpart.date_reported || 'N/A'}</span>
                        </div>
                        <div style="color: var(--text-muted); font-size: 0.75rem; margin-bottom: 6px;">
                            <strong>Reporter:</strong> ${repName} (${repEmail})
                        </div>
                        <div style="font-style: italic; background: rgba(0,0,0,0.25); padding: 4px 8px; border-radius: 4px; margin-bottom: 8px; font-size: 0.76rem;">
                            "${counterpart.description || 'No description provided.'}"
                        </div>

                        <div style="display:flex; justify-content: flex-end; align-items: center; gap: 8px;">
                            <button type="button" class="btn btn-secondary" style="padding: 3px 10px; font-size: 0.75rem;" onclick="LostFoundModule.openItemDetailModal('${cpId}')">
                                View Post
                            </button>
                            ${isPendingCounterpart ? `<button type="button" class="btn btn-primary" style="padding: 3px 10px; font-size: 0.75rem; background: linear-gradient(135deg, #6366f1, #8b5cf6); border: none;"
                                onclick="LostFoundModule.openNotifyModal('${cpId}', '${this.currentDetailItemId}', ${pct != null ? pct : 0})"
                                title="Send Gmail notification to the Lost item reporter to check mobile app">
                                📧 Notify Reporter
                            </button>` : ''}
                        </div>
                    </div>
                </div>
            </div>
            `;
        }).join('');
    },

    async scanItemAiMatches() {
        if (!this.currentDetailItemId) return;
        const currentItem = this.allItems.find(i => String(i.item_id || i.id) === String(this.currentDetailItemId));
        if (currentItem && currentItem.status !== 'Pending') {
            showToast('AI visual matching is only available for items with Pending status.', 'warning');
            return;
        }

        const spinner = document.getElementById('btn-rescan-spinner');
        const text = document.getElementById('btn-rescan-text');
        const btn = document.getElementById('btn-rescan-item-ai');

        if (btn) btn.disabled = true;
        if (spinner) spinner.innerHTML = '⏳';
        if (text) text.textContent = 'Scanning...';
        showToast('🤖 AI visual matching started...', 'info');

        try {
            const res = await API.post(`/api/lost-found/items/${this.currentDetailItemId}/scan-ai`, {});
            if (res.success) {
                showToast(`AI scan complete: ${res.count || 0} match candidate(s) (>50%) found!`, 'success');
                await this.loadDetailAiMatches(this.currentDetailItemId);
            } else {
                throw new Error(res.message || 'AI scan failed.');
            }
        } catch (err) {
            console.error('Scan AI Error:', err);
            const msg = err.message && err.message.toLowerCase().includes('fetch')
                ? 'Server connection error or model is still loading. Please make sure the Flask server is running and try again.'
                : (err.message || 'Failed to execute AI image matching');
            showToast(msg, 'error');
        } finally {
            if (btn) btn.disabled = false;
            if (spinner) spinner.innerHTML = '🔄';
            if (text) text.textContent = 'Run AI Scan';
        }
    },

    closeItemDetailModal() {
        const modal = document.getElementById('item-detail-modal');
        if (modal) modal.classList.remove('active');
        this.currentDetailItemId = null;
    },

    _updateDateLabel(itemType) {
        const lbl = document.getElementById('create-lf-date-label');
        if (lbl) lbl.textContent = (itemType === 'Found') ? 'Found Date' : 'Lost Date';
    },

    _getTodayStr() {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    },

    openCreateModal() {
        const todayStr = this._getTodayStr();
        const dateInput = document.getElementById('create-lf-date');
        if (dateInput) {
            dateInput.max = todayStr;
            dateInput.value = todayStr;
        }

        // Set label to match current type
        const typeSelect = document.getElementById('create-lf-type');
        if (typeSelect) {
            this._updateDateLabel(typeSelect.value);
            typeSelect.onchange = () => this._updateDateLabel(typeSelect.value);
        }

        this.removeAllImages();
        const modal = document.getElementById('lf-create-modal');
        if (modal) modal.classList.add('active');
    },

    closeCreateModal() {
        const modal = document.getElementById('lf-create-modal');
        if (modal) modal.classList.remove('active');
        this.removeAllImages();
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

        const MAX_COUNT = 10;
        const remaining = MAX_COUNT - this.currentImagesData.length;
        const toLoad = files.slice(0, remaining);
        if (files.length > remaining) {
            showToast(`Maximum ${MAX_COUNT} photos. Only first ${remaining} added.`, 'warning');
        }

        for (const file of toLoad) {
            try {
                const base64 = await this._compressImageFile(file);
                if (base64) {
                    this.currentImagesData.push(base64);
                }
            } catch (err) {}
        }

        this._renderImagePreviews();
        event.target.value = '';
    },

    _renderImagePreviews() {
        const strip = document.getElementById('lf-image-preview-strip');
        const dropzone = document.getElementById('lf-dropzone');
        const previewSection = document.getElementById('lf-preview-section');

        if (!strip) return;

        if (this.currentImagesData.length === 0) {
            if (dropzone) dropzone.style.display = 'flex';
            if (previewSection) previewSection.style.display = 'none';
            strip.innerHTML = '';
            return;
        }

        if (dropzone) dropzone.style.display = 'none';
        if (previewSection) previewSection.style.display = 'block';

        strip.innerHTML = this.currentImagesData.map((src, idx) => `
            <div style="position:relative;flex:0 0 auto;width:90px;height:90px;border-radius:8px;overflow:hidden;border:1px solid var(--border-glass);">
                <img src="${src}" style="width:100%;height:100%;object-fit:cover;">
                <button type="button" onclick="LostFoundModule.removeImage(${idx})" title="Remove" style="position:absolute;top:2px;right:2px;background:rgba(0,0,0,0.7);border:none;color:#fff;width:20px;height:20px;border-radius:50%;cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center;padding:0;">&times;</button>
            </div>
        `).join('');
    },

    removeImage(idx) {
        if (idx === undefined) {
            // Remove all (legacy call from removeImage())
            this.currentImagesData = [];
        } else {
            this.currentImagesData.splice(idx, 1);
        }
        this._renderImagePreviews();
    },

    removeAllImages() {
        this.currentImagesData = [];
        this._renderImagePreviews();
        const fileInput = document.getElementById('create-lf-image');
        if (fileInput) fileInput.value = '';
    },

    async saveItem(event) {
        event.preventDefault();
        const item_type = document.getElementById('create-lf-type').value;
        const category = document.getElementById('create-lf-category').value;
        const title = document.getElementById('create-lf-title').value.trim();
        const location = document.getElementById('create-lf-location').value.trim();
        const date_reported = document.getElementById('create-lf-date').value;
        const description = document.getElementById('create-lf-desc').value.trim();

        if (!title || !location || !description) {
            showToast('Please fill in all required fields.', 'error');
            return;
        }

        const todayStr = this._getTodayStr();
        if (date_reported && date_reported > todayStr) {
            showToast('Lost / Found date cannot be in the future.', 'error');
            return;
        }

        const submitBtn = event.target.querySelector('button[type="submit"]');
        const origBtnText = submitBtn ? submitBtn.innerHTML : 'Create Item Record';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = (item_type === 'Lost' && this.currentImagesData.length > 0)
                ? '🤖 Scanning with AI...'
                : 'Saving item...';
        }

        try {
            const currentUserId = (typeof AuthManager !== 'undefined' && AuthManager.currentUser)
                ? (AuthManager.currentUser.user_id || AuthManager.currentUser.id || AuthManager.currentUser.role_id || null)
                : null;

            const payload = {
                user_id: currentUserId,
                item_type,
                category,
                title,
                location,
                date_reported,
                description,
                images: this.currentImagesData.length > 0 ? this.currentImagesData : [],
                image_url: this.currentImagesData.length > 0 ? this.currentImagesData[0] : null
            };

            const data = await API.post('/api/lost-found/items', payload);
            if (data.success) {
                this.closeCreateModal();
                event.target.reset();
                if (data.item) {
                    const newItemId = data.item.item_id || data.item.id;
                    if (window.markSelfAction && newItemId) window.markSelfAction(newItemId);
                    this.allItems.unshift(data.item);
                    const scrollY = window.scrollY || document.documentElement.scrollTop;
                    this.filterItems();
                    this.updateStats();
                    window.scrollTo({ top: scrollY, behavior: 'instant' });
                } else {
                    this.loadData();
                }

                const aiMatches = data.ai_matches || (data.item && data.item.ai_matches) || [];
                if (aiMatches.length > 0) {
                    showToast(`🤖 AI detected ${aiMatches.length} matching found item(s) (>50% similarity)!`, 'success');
                    this.showAiMatchesModal(data.item, aiMatches);
                } else if (item_type === 'Lost' && payload.images.length > 0) {
                    showToast(`Lost item created! AI scanned found items — no match > 50% found.`, 'info');
                } else {
                    showToast(`Lost & Found ${item_type} record created successfully!`, 'success');
                }
            }
        } catch (err) {
            showToast(err.message || 'Failed to create item post', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = origBtnText;
            }
        }
    },

    /* ── AI Matching Results Modal ── */
    showAiMatchesModal(lostItem, matches) {
        const modal = document.getElementById('lf-ai-matches-modal');
        if (!modal) return;

        // Track which lost item opened this modal (for Notify button)
        this.currentAiLostItemId = lostItem.item_id || lostItem.id;

        // Populate query Lost Item summary banner
        const queryImg = document.getElementById('lf-ai-lost-img');
        const defaultImg = 'https://images.unsplash.com/photo-1584905066893-7d5c142ba4e1?w=500';
        const lostImages = this.getValidImages(lostItem);
        const lostImgSrc = lostImages.length > 0 ? lostImages[0] : (lostItem.image_url || defaultImg);
        if (queryImg) queryImg.src = lostImgSrc;

        const queryTitle = document.getElementById('lf-ai-lost-title');
        if (queryTitle) queryTitle.textContent = lostItem.title;

        const queryLoc = document.getElementById('lf-ai-lost-loc');
        if (queryLoc) queryLoc.textContent = lostItem.location || 'Location Not Specified';

        const queryDate = document.getElementById('lf-ai-lost-date');
        if (queryDate) queryDate.textContent = lostItem.date_reported || 'Today';

        const queryId = document.getElementById('lf-ai-lost-id');
        if (queryId) queryId.textContent = this.formatLFId(lostItem.item_id || lostItem.id);

        // Only display results where found item candidate is Pending
        const pendingMatches = (matches || []).filter(m => {
            const found = m.found_item || {};
            return !found.status || found.status === 'Pending';
        });

        const countBadge = document.getElementById('lf-ai-match-count-badge');
        if (countBadge) countBadge.textContent = `${pendingMatches.length} Candidate(s) > 50%`;

        // Render matched found items cards
        const listContainer = document.getElementById('lf-ai-matches-list');
        if (listContainer) {
            listContainer.innerHTML = pendingMatches.map((m, idx) => {
                const found = m.found_item || {};
                const foundId = found.item_id || found.id || m.found_item_id;
                const foundImages = this.getValidImages(found);
                const foundImgSrc = foundImages.length > 0 ? foundImages[0] : (found.image_url || defaultImg);
                const pct = m.percentage_num || Math.round((m.similarity_score || 0) * 100);

                // Tiered visual color coding
                let colorTheme = '#10b981'; // Green (>= 80%)
                let bgBadge = 'rgba(16, 185, 129, 0.15)';
                let borderBadge = 'rgba(16, 185, 129, 0.35)';
                let verdictLabel = m.match_verdict || 'High Match';

                if (pct < 65) {
                    colorTheme = '#06b6d4'; // Cyan (50% - 64%)
                    bgBadge = 'rgba(6, 182, 212, 0.15)';
                    borderBadge = 'rgba(6, 182, 212, 0.35)';
                } else if (pct < 80) {
                    colorTheme = '#f59e0b'; // Amber (65% - 79%)
                    bgBadge = 'rgba(245, 158, 11, 0.15)';
                    borderBadge = 'rgba(245, 158, 11, 0.35)';
                }

                const repName = found.reporter_name || found.user_name || 'Admin / Security';
                const repEmail = found.reporter_email || found.user_email || 'campus@tarumt.edu.my';
                const foundCacheKey = this.registerImages('found_' + foundId + '_' + idx, foundImages);

                return `
                <div style="background: rgba(15, 23, 42, 0.65); border: 1px solid var(--border-glass); border-radius: 10px; padding: 14px; margin-bottom: 12px; transition: all 0.2s ease;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 10px;">
                        <div style="display:flex; align-items:center; gap: 8px;">
                            <span style="font-weight:700; color:${colorTheme}; font-size: 0.95rem;">#${m.rank || (idx + 1)} Match</span>
                            <span class="badge" style="background:${bgBadge}; color:${colorTheme}; border:1px solid ${borderBadge}; font-weight:600;">
                                ${pct}% Similarity &bull; ${verdictLabel}
                            </span>
                        </div>
                        <span class="badge badge-active" style="font-family: monospace; font-size: 0.75rem;">
                            ${this.formatLFId(foundId)}
                        </span>
                    </div>

                    <div style="display:grid; grid-template-columns: 100px 1fr; gap: 14px; align-items: start;">
                        <!-- Found item thumbnail -->
                        <div style="cursor:pointer; border-radius: 8px; overflow:hidden; width:100px; height:100px; border:1px solid var(--border-glass); flex-shrink:0;" onclick="LostFoundModule.openCachedImage('${foundCacheKey}', 0)" title="Click to zoom image">
                            <img src="${foundImgSrc}" alt="Found Item" style="width:100%; height:100%; object-fit:cover;" onerror="this.src='${defaultImg}'">
                        </div>

                        <!-- Found item info -->
                        <div style="font-size: 0.82rem; line-height: 1.5; color: var(--text-secondary);">
                            <div style="font-size: 1rem; font-weight: 600; color: var(--text-primary); margin-bottom: 4px;">
                                ${found.title || 'Untitled Found Item'}
                            </div>
                            <div style="display:flex; flex-wrap:wrap; gap: 12px; margin-bottom: 6px;">
                                <span><strong>Category:</strong> ${found.category || 'General'}</span>
                                <span><strong>Location:</strong> ${found.location || 'Campus'}</span>
                                <span><strong>Date Found:</strong> ${found.date_reported || 'N/A'}</span>
                            </div>
                            <div style="color: var(--text-muted); margin-bottom: 6px;">
                                <strong>Reported By:</strong> ${repName} (${repEmail})
                            </div>
                            <div style="font-style: italic; background: rgba(0,0,0,0.25); padding: 6px 10px; border-radius: 6px; margin-bottom: 10px;">
                                "${found.description || 'No detailed description provided.'}"
                            </div>

                            <div style="display:flex; justify-content: flex-end; gap: 10px;">
                                <button type="button" class="btn btn-secondary" style="padding: 4px 12px; font-size: 0.78rem;" onclick="LostFoundModule.closeAiMatchesModal(); LostFoundModule.openItemDetailModal('${foundId}');">
                                    View Found Item
                                </button>
                                <button type="button" class="btn btn-primary" style="padding: 4px 12px; font-size: 0.78rem; background: linear-gradient(135deg, #6366f1, #8b5cf6); border: none;"
                                    onclick="LostFoundModule.openNotifyModal('${foundId}', '${this.currentAiLostItemId}', ${pct})"
                                    title="Send Gmail notification to the Lost item reporter to check mobile app">
                                    📧 Notify Lost Reporter
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                `;
            }).join('');
        }

        modal.classList.add('active');
    },

    closeAiMatchesModal() {
        const modal = document.getElementById('lf-ai-matches-modal');
        if (modal) modal.classList.remove('active');
    },

    /* ── Match Notification Confirmation Modal ── */
    openNotifyModal(itemA, itemB, similarityPct) {
        this._pendingNotifyData = {
            itemA,
            itemB,
            similarityPct
        };
        const modal = document.getElementById('lf-match-notify-modal');
        if (modal) {
            modal.style.display = 'flex';
            modal.classList.add('active');
        }

        const pctEl = document.getElementById('lf-notify-modal-pct');
        if (pctEl) {
            pctEl.textContent = `${similarityPct}%`;
            pctEl.style.color = similarityPct >= 80 ? '#10b981' : (similarityPct >= 65 ? '#f59e0b' : '#06b6d4');
        }
        const confirmBtn = document.getElementById('lf-notify-modal-confirm-btn');
        if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Send Notification';
        }
    },

    closeNotifyModal() {
        const modal = document.getElementById('lf-match-notify-modal');
        if (modal) {
            modal.classList.remove('active');
            modal.style.display = 'none';
        }
        this._pendingNotifyData = null;
    },

    async confirmSendNotifyEmail() {
        if (!this._pendingNotifyData) return;
        const { itemA, itemB, similarityPct } = this._pendingNotifyData;
        const confirmBtn = document.getElementById('lf-notify-modal-confirm-btn');

        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Sending Email...';
        }

        try {
            const res = await API.post('/api/lost-found/notify-match', {
                their_item_id: itemA,
                matched_item_id: itemB,
                similarity_pct: similarityPct
            });

            // Instantly dismiss modal so success message is front and center
            this.closeNotifyModal();

            if (res.success) {
                showToast(`✅ Alert email sent to Lost item reporter (${res.recipient_email})!`, 'success');
            } else {
                showToast(`❌ Failed to send: ${res.message}`, 'error');
            }
        } catch (err) {
            if (confirmBtn) {
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Send Notification';
            }
            showToast(`❌ Error sending notification: ${err.message || 'Network error'}`, 'error');
        }
    },

    notifyMatchReporter(itemA, itemB, similarityPct) {
        this.openNotifyModal(itemA, itemB, similarityPct);
    }
};

// Keyboard navigation for LF image preview modal
document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('lf-image-preview-modal');
    if (modal && modal.classList.contains('open')) {
        if (e.key === 'Escape') LostFoundModule.closeImageModal();
        if (e.key === 'ArrowLeft') LostFoundModule.prevModalImage();
        if (e.key === 'ArrowRight') LostFoundModule.nextModalImage();
    }
    const aiModal = document.getElementById('lf-ai-matches-modal');
    if (aiModal && aiModal.classList.contains('active')) {
        if (e.key === 'Escape') LostFoundModule.closeAiMatchesModal();
    }
    const notifyModal = document.getElementById('lf-match-notify-modal');
    if (notifyModal && notifyModal.classList.contains('active')) {
        if (e.key === 'Escape') LostFoundModule.closeNotifyModal();
    }
});
