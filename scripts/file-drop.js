// scripts/file-drop.js
// Turns every <input type="file"> on the page into a styled drop zone:
// click / tap to choose, or drag a file onto it. The original input stays in place
// (invisible, covering the zone), so editor.js keeps reading input.files as before.
// Also picks up inputs that are created later (new image blocks).
(function () {
    const TEXT = {
        dragMain: 'Přetáhněte soubor',
        dragOr: 'nebo klikněte pro výběr',
        tap: 'Klepněte pro výběr souboru',
        clear: 'Odebrat soubor',
        wrongType: 'Tento typ souboru není povolen.',
        accept: { image: 'Obrázek', video: 'Video', both: 'Obrázek nebo video' }
    };

    const UPLOAD_ICON = `
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor"
             stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 16V4M12 4l-4 4M12 4l4 4"/>
            <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>
        </svg>`;

    function matchesAccept(file, accept) {
        if (!accept) return true;
        const name = file.name.toLowerCase();
        const type = (file.type || '').toLowerCase();
        return accept.split(',')
            .map(rule => rule.trim().toLowerCase())
            .filter(Boolean)
            .some(rule => {
                if (rule.startsWith('.')) return name.endsWith(rule);
                if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
                return type === rule;
            });
    }

    function describeAccept(accept) {
        const a = (accept || '').toLowerCase();
        const image = a.includes('image/');
        const video = a.includes('video/');
        if (image && video) return TEXT.accept.both;
        if (image) return TEXT.accept.image;
        if (video) return TEXT.accept.video;
        return '';
    }

    function formatSize(bytes) {
        if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    }

    function hasFiles(e) {
        return !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    }

    function enhance(input) {
        if (input.dataset.fileDropReady) return;
        input.dataset.fileDropReady = 'true';

        const zone = document.createElement('div');
        zone.className = 'file-drop';
        zone.innerHTML = `
            <div class="file-drop-empty">
                <span class="file-drop-icon">${UPLOAD_ICON}</span>
                <span class="file-drop-text">
                    <span class="fd-desktop"><strong>${TEXT.dragMain}</strong> ${TEXT.dragOr}</span>
                    <span class="fd-touch"><strong>${TEXT.tap}</strong></span>
                </span>
                <span class="file-drop-accept"></span>
            </div>
            <div class="file-drop-chosen">
                <div class="file-drop-preview"></div>
                <div class="file-drop-info">
                    <div class="file-drop-name"></div>
                    <div class="file-drop-meta"></div>
                </div>
                <button type="button" class="file-drop-clear" aria-label="${TEXT.clear}" title="${TEXT.clear}">&times;</button>
            </div>
            <div class="file-drop-error" role="alert"></div>
        `;

        input.parentNode.insertBefore(zone, input);
        zone.appendChild(input);

        const previewBox = zone.querySelector('.file-drop-preview');
        const nameEl = zone.querySelector('.file-drop-name');
        const metaEl = zone.querySelector('.file-drop-meta');
        const errorEl = zone.querySelector('.file-drop-error');
        const clearBtn = zone.querySelector('.file-drop-clear');
        zone.querySelector('.file-drop-accept').textContent = describeAccept(input.accept);

        let objectUrl = null;
        let errorTimer = null;

        function showError(message) {
            errorEl.textContent = message;
            zone.classList.add('has-error');
            clearTimeout(errorTimer);
            errorTimer = setTimeout(clearError, 3500);
        }

        function clearError() {
            clearTimeout(errorTimer);
            errorEl.textContent = '';
            zone.classList.remove('has-error');
        }

        // Redraws the zone from whatever input.files currently holds
        function sync() {
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
                objectUrl = null;
            }
            previewBox.innerHTML = '';

            const file = input.files && input.files[0];
            zone.classList.toggle('has-file', !!file);
            if (!file) return;

            nameEl.textContent = file.name;
            metaEl.textContent = formatSize(file.size);

            objectUrl = URL.createObjectURL(file);
            if ((file.type || '').startsWith('image/')) {
                const img = document.createElement('img');
                img.src = objectUrl;
                img.alt = '';
                previewBox.appendChild(img);
            } else if ((file.type || '').startsWith('video/')) {
                const video = document.createElement('video');
                video.src = `${objectUrl}#t=0.1`;
                video.muted = true;
                video.preload = 'metadata';
                video.playsInline = true;
                previewBox.appendChild(video);
            } else {
                previewBox.textContent = '📄';
            }
        }

        function takeFile(file) {
            if (!file) return;
            if (!matchesAccept(file, input.accept)) {
                showError(TEXT.wrongType);
                return;
            }
            const transfer = new DataTransfer();
            transfer.items.add(file);
            input.files = transfer.files;
            clearError();
            sync();
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // Normal picking through the dialog
        input.addEventListener('change', () => { clearError(); sync(); });
        // editor.js restores drafts by setting input.files directly
        input.addEventListener('file-input-sync', sync);

        clearBtn.addEventListener('click', () => {
            input.value = '';
            sync();
            input.dispatchEvent(new Event('change', { bubbles: true }));
        });

        // Drag & drop
        zone.addEventListener('dragenter', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            zone.classList.add('is-dragover');
        });

        zone.addEventListener('dragover', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            zone.classList.add('is-dragover');
        });

        zone.addEventListener('dragleave', (e) => {
            if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-dragover');
        });

        zone.addEventListener('drop', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault(); // stops the browser's own handling (and opening the file)
            zone.classList.remove('is-dragover');
            takeFile(e.dataTransfer.files[0]);
        });

        zone._syncFileDrop = sync;
        sync();
    }

    function scan(root) {
        if (root.matches && root.matches('input[type="file"]')) enhance(root);
        if (root.querySelectorAll) root.querySelectorAll('input[type="file"]').forEach(enhance);
    }

    function init() {
        scan(document);

        new MutationObserver((records) => {
            records.forEach(r => r.addedNodes.forEach(n => { if (n.nodeType === 1) scan(n); }));
        }).observe(document.body, { childList: true, subtree: true });

        // form.reset() empties the inputs without any event
        document.addEventListener('reset', () => {
            setTimeout(() => {
                document.querySelectorAll('.file-drop').forEach(z => z._syncFileDrop && z._syncFileDrop());
            }, 0);
        }, true);

        // A file dropped next to a zone would make the browser navigate away to it
        ['dragover', 'drop'].forEach(type => {
            window.addEventListener(type, (e) => {
                if (hasFiles(e) && !(e.target.closest && e.target.closest('.file-drop'))) e.preventDefault();
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();