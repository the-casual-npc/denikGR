// scripts/banners.js
// Banners under the navbar (article pages + main page).
//
// Data: banners/<bannerId> -> { title, description, image }
//   title:       header of the banner
//   description: text (paragraphs separated by line breaks) OR an array of paragraphs
//   image:       URL (or a path on the site) of a picture / GIF, shown on the left
// An article lists its banners in a "banners" field: an array of banner IDs.

const BANNER_MODE = 'carousel';               // 'carousel' = one at a time with arrows | 'stack' = all below each other
const BANNER_FIELDS = ['banners', 'Banners']; // accepted field names (the first one found is used)

// Banner IDs from a document (article / settings) as a clean array of strings
function getBannerIds(data) {
    const field = BANNER_FIELDS.find(name => data[name] !== undefined && data[name] !== null);
    if (!field) return [];

    const raw = data[field];
    const list = Array.isArray(raw) ? raw : [raw];
    return [...new Set(list.map(id => String(id).trim()).filter(Boolean))];
}

function bannerParagraphs(description) {
    const raw = Array.isArray(description) ? description : String(description || '').split(/\n+/);
    return raw.map(p => String(p).trim()).filter(Boolean);
}

// Loads banners in the given order; unknown IDs are skipped
async function loadBanners(ids) {
    const results = await Promise.all(ids.map(async (id) => {
        try {
            const snap = await db.collection('banners').doc(id).get();
            if (!snap.exists) {
                console.warn(`Banner "${id}" does not exist.`);
                return null;
            }
            const data = snap.data();
            return {
                id: snap.id,
                title: data.title || '',
                paragraphs: bannerParagraphs(data.description),
                image: data.image || ''
            };
        } catch (err) {
            console.warn(`Could not load banner "${id}":`, err);
            return null;
        }
    }));

    return results.filter(b => b && (b.title || b.paragraphs.length || b.image));
}

function buildBannerSlide(banner) {
    const slide = document.createElement('div');
    slide.className = 'banner-slide active';

    if (banner.image) {
        const media = document.createElement('div');
        media.className = 'banner-media';

        const img = document.createElement('img');
        img.className = 'banner-image';
        img.src = banner.image;
        img.alt = '';
        img.addEventListener('error', () => media.remove()); // missing file: drop the picture column

        media.appendChild(img);
        slide.appendChild(media);
    }

    const text = document.createElement('div');
    text.className = 'banner-text';

    if (banner.title) {
        const title = document.createElement('h2');
        title.className = 'banner-title';
        title.textContent = banner.title;
        text.appendChild(title);
    }

    banner.paragraphs.forEach((paragraph) => {
        const p = document.createElement('p');
        p.textContent = paragraph;
        text.appendChild(p);
    });

    slide.appendChild(text);
    return slide;
}

// container: the (initially hidden) element under the navbar; it is revealed when there is something to show
function renderBanners(container, banners, mode = BANNER_MODE) {
    container.innerHTML = '';
    container.hidden = banners.length === 0;
    if (banners.length === 0) return;

    const slides = banners.map(buildBannerSlide);
    const carousel = mode === 'carousel' && slides.length > 1;

    const set = document.createElement('section');
    set.className = 'banner-set' + (carousel ? ' carousel' : '');
    set.setAttribute('aria-label', 'Oznámení');
    slides.forEach(slide => set.appendChild(slide));

    if (carousel) {
        let index = 0;
        const dots = [];

        const show = (i) => {
            index = (i + slides.length) % slides.length;
            slides.forEach((slide, n) => {
                slide.classList.toggle('active', n === index);
                slide.setAttribute('aria-hidden', n === index ? 'false' : 'true');
            });
            dots.forEach((dot, n) => dot.classList.toggle('active', n === index));
        };

        const controls = document.createElement('div');
        controls.className = 'banner-controls';

        const prev = document.createElement('button');
        prev.type = 'button';
        prev.className = 'banner-nav-btn';
        prev.textContent = '◀';
        prev.setAttribute('aria-label', 'Předchozí');
        prev.addEventListener('click', () => show(index - 1));

        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'banner-nav-btn';
        next.textContent = '▶';
        next.setAttribute('aria-label', 'Další');
        next.addEventListener('click', () => show(index + 1));

        const dotsBox = document.createElement('div');
        dotsBox.className = 'banner-dots';
        slides.forEach((_, n) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'banner-dot';
            dot.setAttribute('aria-label', `Oznámení ${n + 1}`);
            dot.addEventListener('click', () => show(n));
            dots.push(dot);
            dotsBox.appendChild(dot);
        });

        controls.append(prev, dotsBox, next);
        set.appendChild(controls);
        show(0);
    }

    container.appendChild(set);
}