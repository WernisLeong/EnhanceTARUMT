const SidebarFavorites = {
    COLLAPSE_KEY: 'tarumt_sidebar_collapsed',

    init() {
        this.restoreCollapseState();
    },

    toggleCollapse() {
        const sidebar = document.querySelector('.sidebar');
        const mainContent = document.querySelector('.main-content');
        if (!sidebar) return;

        const isCollapsed = sidebar.classList.toggle('collapsed');
        if (mainContent) mainContent.classList.toggle('collapsed', isCollapsed);

        try {
            localStorage.setItem(this.COLLAPSE_KEY, isCollapsed ? 'true' : 'false');
        } catch (e) {}

        this.updateCollapseBtnIcon(isCollapsed);
    },

    restoreCollapseState() {
        try {
            const isCollapsed = localStorage.getItem(this.COLLAPSE_KEY) === 'true';
            const sidebar = document.querySelector('.sidebar');
            const mainContent = document.querySelector('.main-content');

            if (isCollapsed && sidebar) {
                sidebar.classList.add('collapsed');
                if (mainContent) mainContent.classList.add('collapsed');
                this.updateCollapseBtnIcon(true);
            }
        } catch (e) {}
    },

    updateCollapseBtnIcon(isCollapsed) {
        const btn = document.getElementById('sidebar-collapse-toggle');
        if (!btn) return;

        if (isCollapsed) {
            btn.setAttribute('title', 'Expand Sidebar');
            btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="13 17 18 12 13 7"></polyline><polyline points="6 17 11 12 6 7"></polyline></svg>`;
        } else {
            btn.setAttribute('title', 'Collapse Sidebar');
            btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="11 17 6 12 11 7"></polyline><polyline points="18 17 13 12 18 7"></polyline></svg>`;
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    SidebarFavorites.init();
});
