// scripts/index.js

// 1. Fetch up to 5 newest documents using the zero-padded string ID descending sorting order
db.collection("articles")
    .orderBy(firebase.firestore.FieldPath.documentId(), "desc")
    .get()
    .then((querySnapshot) => {
        let sortedArticles = [];

        querySnapshot.forEach((doc) => {
            sortedArticles.push({
                id: doc.id,
                data: doc.data()
            });
        });

        // 2. Hand data off to rendering pipelines if records exist
        if (sortedArticles.length > 0) {
            const latestFeatured = sortedArticles[0]; // Highest ID string
            const olderGridItems = sortedArticles.slice(1); // The following 4 items

            renderFeaturedHTML(latestFeatured);
            renderSubGridHTML(olderGridItems);
        } else {
            document.getElementById('featuredContainer').innerHTML = "<p style='padding:20px; color:#666;'>Zatím nebyly vydány žádné články.</p>";
            document.getElementById('subGridContainer').innerHTML = "";
        }

        showHomepageBanners(sortedArticles);
    })
    .catch((error) => {
        console.error("Chyba při komunikaci s Firestore:", error);
        document.getElementById('featuredContainer').innerHTML = "<p style='color:red; padding:20px;'>Nepodařilo se načíst data z databáze.</p>";
    });

// 3. Inject the dominant Top Article
function renderFeaturedHTML(item) {
    const container = document.getElementById('featuredContainer');
    const article = item.data;

    // Scan your modular array and pick out the very first paragraph block for the home synopsis snippet
    let previewText = "Kliknutím otevřete kompletní podrobnosti o tomto článku...";
    if (article.blocks && Array.isArray(article.blocks)) {
        const firstParagraphBlock = article.blocks.find(block => block.type === 'paragraph');
        if (firstParagraphBlock) {
            previewText = firstParagraphBlock.content;
            // Trim down if paragraph string is incredibly lengthy
            if (previewText.length > 180) {
                previewText = previewText.substring(0, 180) + "...";
            }
        }
    }

    // Date converter format setup
    let displayDate = "Nedávno";
    if (article.date) {
        displayDate = article.date.toDate().toLocaleDateString('cs-CZ', {
            day: 'numeric', month: 'long', year: 'numeric'
        });
    }

    container.innerHTML = `
        <article class="card">
            <a href="article.html?id=${item.id}">
                <img src="${article.coverImage || 'https://picsum.photos/800/500'}" alt="Hlavní Obrázek">
            </a>
            <div class="card-content">
                <span class="category">${article.category || 'Aktuality'}</span>
                <h2 class="card-title"><a href="article.html?id=${item.id}">${article.title}</a></h2>
                <div class="meta">Vydáno: ${displayDate}</div>
                <p>${previewText}</p>
            </div>
        </article>
    `;
}

// 4. Inject the underlying 4 grid cards
function renderSubGridHTML(articlesList) {
    const container = document.getElementById('subGridContainer');
    container.innerHTML = ''; // Wipe pre-existing placeholder examples clean

    if (articlesList.length === 0) {
        return; // Safe exit if there's only 1 post total in database
    }

    articlesList.forEach(item => {
        const article = item.data;
        const card = document.createElement('article');
        card.className = 'card';

        let displayDate = "Nedávno";
        if (article.date) {
            displayDate = article.date.toDate().toLocaleDateString('cs-CZ', {
                day: 'numeric', month: 'long', year: 'numeric'
            });
        }

        card.innerHTML = `
            <a href="article.html?id=${item.id}">
                <img src="${article.coverImage || 'https://picsum.photos/500/350'}" alt="Miniatura">
            </a>
            <div class="card-content">
                <span class="category">${article.category || 'Aktuality'}</span>
                <h3 class="card-title"><a href="article.html?id=${item.id}">${article.title}</a></h3>
                <div class="meta">${displayDate}</div>
            </div>
        `;
        
        container.appendChild(card);
    });
}

// ==========================================================================
// BANNERS (under the navbar)
// ==========================================================================
const DEFAULT_NO_NEWS_DAYS = 7;      // no article for this many days -> the "nothing" banner appears
const NOTHING_BANNER_ID = 'nothing'; // ID of that banner in the "banners" collection

async function showHomepageBanners(articles) {
    try {
        // Optional settings document: settings/homepage -> { banners: [ids], noNewsDays: number }
        let manualIds = [];
        let noNewsDays = DEFAULT_NO_NEWS_DAYS;
        try {
            const settings = await db.collection('settings').doc('homepage').get();
            if (settings.exists) {
                manualIds = getBannerIds(settings.data());
                const days = Number(settings.data().noNewsDays);
                if (days > 0) noNewsDays = days;
            }
        } catch (err) {
            console.warn("Could not read settings/homepage (using defaults):", err);
        }

        // Date of the newest article
        const newestMillis = articles.reduce((max, article) => {
            const millis = article.data.date ? article.data.date.toMillis() : 0;
            return Math.max(max, millis);
        }, 0);

        const noArticles = articles.length === 0;
        const tooOld = newestMillis > 0 && Date.now() - newestMillis > noNewsDays * 24 * 60 * 60 * 1000;

        const ids = [...manualIds];
        if (noArticles || tooOld) ids.unshift(NOTHING_BANNER_ID);

        const uniqueIds = [...new Set(ids)];
        if (uniqueIds.length === 0) return;

        const banners = await loadBanners(uniqueIds);
        renderBanners(document.getElementById('bannerContainer'), banners);
    } catch (err) {
        console.error("Failed to show the homepage banners:", err);
    }
}

// ==========================================================================
// FEATURED PEOPLE (sidebar boxes, filled from their profiles)
// ==========================================================================
// Paste the Firebase UIDs of the three people here. The easiest way to find a UID:
// open the person from the "Osobnosti" page and copy what follows "uid=" in the address bar.
const FEATURED_PROFILE_UIDS = [
    'XoehMKrNpHZYwIFPyxdzpLfHNFC2',
    'DZdlI34R91OAjkbAEZ32C60RDb93',
    'FOtKqUIrcCgiiNcSx1rIOif95lP2'
];

const PERSON_BIO_PREVIEW_LENGTH = 140;

const PERSON_AVATAR_SVG = `
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z"/>
    </svg>
`;

async function loadFeaturedPeople() {
    const host = document.getElementById('featuredProfiles');
    if (!host) return;

    const snaps = await Promise.all(FEATURED_PROFILE_UIDS.map(uid =>
        db.collection('users').doc(uid).get().catch((err) => {
            console.warn(`Could not load the profile of ${uid}:`, err);
            return null;
        })
    ));

    snaps.forEach((snap, i) => {
        if (!snap || !snap.exists) return; // unknown / not yet filled in UID: skipped
        host.appendChild(buildPersonBox(FEATURED_PROFILE_UIDS[i], snap.data()));
    });
}

function buildPersonBox(uid, data) {
    const box = document.createElement('a');
    box.className = 'widget author-box person-box';
    box.href = `profile.html?uid=${encodeURIComponent(uid)}`;

    if (/^#[0-9a-fA-F]{6}$/.test(data.profileColor || '')) {
        box.style.setProperty('--accent', data.profileColor);
    }

    // Profile picture, or a silhouette when there is none (or it fails to load)
    const avatar = document.createElement('div');
    avatar.className = 'person-avatar';
    if (data.photoURL) {
        const img = document.createElement('img');
        img.src = data.photoURL;
        img.alt = '';
        img.addEventListener('error', () => { avatar.innerHTML = PERSON_AVATAR_SVG; });
        avatar.appendChild(img);
    } else {
        avatar.innerHTML = PERSON_AVATAR_SVG;
    }

    const nickname = data.nickname || 'Uživatel';
    const name = document.createElement('div');
    name.className = 'author-name';
    name.textContent = nickname;

    box.append(avatar, name);

    // "aka <Minecraft name>": verified players only (skipped when identical to the display name)
    if (data.verified === true && data.minecraftName
        && data.minecraftName.toLowerCase() !== nickname.toLowerCase()) {
        const aka = document.createElement('div');
        aka.className = 'person-aka';
        aka.textContent = `aka ${data.minecraftName}`;
        box.appendChild(aka);
    }

    // Part of the bio
    const flatBio = (data.bio || '').replace(/\s+/g, ' ').trim();
    if (flatBio) {
        const bio = document.createElement('p');
        bio.className = 'author-bio';
        bio.textContent = flatBio.length > PERSON_BIO_PREVIEW_LENGTH
            ? flatBio.slice(0, PERSON_BIO_PREVIEW_LENGTH).trimEnd() + '…'
            : flatBio;
        box.appendChild(bio);
    }

    return box;
}

loadFeaturedPeople();