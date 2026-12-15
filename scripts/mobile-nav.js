// scripts/mobile-nav.js
// Phone navigation: hides the navbar behind a hamburger button and slides it in from the left.
// It reuses the existing <nav> markup, so no HTML changes are needed on any page.
// Include it on every page (or paste it at the bottom of auth.js, which is already on every page).
(function () {
    const MOBILE_QUERY = window.matchMedia('(max-width: 760px)');

    function initMobileNav() {
        const header = document.querySelector('header');
        const nav = header && header.querySelector('nav');
        const headerTop = header && header.querySelector('.header-top');
        if (!nav || !headerTop || nav.dataset.mobileNavReady) return;
        nav.dataset.mobileNavReady = 'true';

        const navContainer = nav.querySelector('.nav-container');
        const navLinks = nav.querySelector('.nav-links');
        const navRight = nav.querySelector('.nav-right');

        nav.id = nav.id || 'mainNav';

        // Hamburger button (next to the logo)
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'nav-toggle-btn';
        toggleBtn.setAttribute('aria-label', 'Otevřít menu');
        toggleBtn.setAttribute('aria-controls', nav.id);
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.innerHTML = '<span></span><span></span><span></span>';
        headerTop.appendChild(toggleBtn);

        // Dark backdrop behind the drawer
        const backdrop = document.createElement('div');
        backdrop.className = 'nav-backdrop';
        header.appendChild(backdrop);

        // Close button inside the drawer
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'nav-close-btn';
        closeBtn.setAttribute('aria-label', 'Zavřít menu');
        closeBtn.innerHTML = '&times;';
        nav.appendChild(closeBtn);

        // Section labels (hidden on desktop by the CSS)
        if (navContainer && navLinks) {
            const categoriesLabel = document.createElement('div');
            categoriesLabel.className = 'nav-section-label categories';
            categoriesLabel.textContent = 'Kategorie článků';
            navLinks.parentNode.insertBefore(categoriesLabel, navLinks);
        }
        if (navRight) {
            const moreLabel = document.createElement('div');
            moreLabel.className = 'nav-section-label more';
            moreLabel.textContent = 'Další';
            navRight.insertBefore(moreLabel, navRight.firstChild);
        }

        function setOpen(open) {
            nav.classList.toggle('open', open);
            backdrop.classList.toggle('open', open);
            document.body.classList.toggle('nav-open', open);
            toggleBtn.setAttribute('aria-expanded', String(open));
        }

        toggleBtn.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
        closeBtn.addEventListener('click', () => setOpen(false));
        backdrop.addEventListener('click', () => setOpen(false));

        // Close after picking something (links, the log-in button, user-menu items).
        // The button that only expands the user menu keeps the drawer open.
        nav.addEventListener('click', (e) => {
            if (e.target.closest('a, #openAuthBtn, .user-dropdown-item')) setOpen(false);
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') setOpen(false);
        });

        // Rotating the phone / resizing to desktop: reset
        MOBILE_QUERY.addEventListener('change', (e) => {
            if (!e.matches) setOpen(false);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMobileNav);
    } else {
        initMobileNav();
    }
})();