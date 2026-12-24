/* ==========================================================================
   app.js — Tiles Fun | Photo mosaic viewer with CSS Flexbox wrap layout + lightbox
   Pure vanilla JS — no frameworks, no build tools, no external CDN dependencies.
   ========================================================================== */

const APP_JS_VERSION = 'v21-relative-home';
console.log(
    `%c[Tiles Fun] app.js VERSION: ${APP_JS_VERSION}`,
    'color: #0f0; background: #000; font-size: 14px; font-weight: bold; padding: 4px;'
);

// ---------------------------------------------------------------------------
// Constants — tweak these at the top
// ---------------------------------------------------------------------------
const SWIPE_THRESHOLD      = 50;        // min px delta for a swipe to count
const OBSERVER_ROOT_MARGIN = '300px';   // load images 300px before they enter viewport
const ZIP_FETCH_TIMEOUT_MS = 45000;
const JSON_FETCH_TIMEOUT_MS = 60000;
const JSZIP_SRC = 'js/jszip-3.10.1.min.js';
const ZIP_VERSION_KEY = 'memes_gallery_zip_version';

// 1×1 transparent PNG data URI — used as initial placeholder & when unloading
const EMPTY_PLACEHOLDER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// ---------------------------------------------------------------------------
// Shared state
// ---------------------------------------------------------------------------
let allEntries  = [];         // initial hourly-shuffled pool (flat entry array)
let layout      = [];         // lightbox navigation order = flat entry array
let currentIdx  = -1;         // index of the image currently open in the lightbox
let touchStartX = 0;          // for swipe detection
let preloaded   = new Set();  // URLs already preloaded (lightbox)
let observer    = null;       // IntersectionObserver instance
let searchFilterActive = false;
let activeSearchQuery = null;
let searchOpenedAt = 0;
let jsZipPromise = null;

// ---------------------------------------------------------------------------
// DOM references (cached after DOMContentLoaded)
// ---------------------------------------------------------------------------
let $mosaic, $lightbox, $lbImg, $lbCount, $lbSpinner, $lbInfo;
let $lbDescription, $errorBanner;
let $loadingOverlay, $searchPanel, $searchInput, $searchEmpty;
let $searchShare, $searchCount;

// ---------------------------------------------------------------------------
// Seedable PRNG — Mulberry32
// ---------------------------------------------------------------------------
function mulberry32(seed) {
    let s = seed | 0;
    return function () {
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Seeded Fisher-Yates shuffle (in-place, returns the same array reference)
// ---------------------------------------------------------------------------
function seededShuffle(seed, arr) {
    const rng = mulberry32(seed);
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// ---------------------------------------------------------------------------
// Hourly seed — YYYYMMDDHH as integer
// ---------------------------------------------------------------------------
function hourlySeed() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const yyyy = d.getFullYear();
    const mm   = pad(d.getMonth() + 1);
    const dd   = pad(d.getDate());
    const hh   = pad(d.getHours());
    return parseInt(`${yyyy}${mm}${dd}${hh}`, 10);
}

// ---------------------------------------------------------------------------
// Normalise images.json entries into a flat array
// ---------------------------------------------------------------------------
function normalizeSearchText(value) {
    return String(value || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function normaliseEntries(raw) {
    const entries = [];
    for (const [filename, info] of Object.entries(raw)) {
        const dims = info.thumb_dimensions || [200, 200]; // fallback square
        const description = typeof info.description === 'string'
            ? info.description.trim() : '';
        const originalFilename = typeof info.original_filename === 'string'
            ? info.original_filename : '';
        entries.push({
            filename,
            description,
            normDescription: normalizeSearchText(description),
            normOriginalFilename: normalizeSearchText(originalFilename),
            thumb: `thumbs/${info.subdir}/${filename}`,
            full:  `pics/${info.subdir}/${filename}`,
            w: dims[0],
            h: dims[1],
        });
    }
    return entries;
}

// ---------------------------------------------------------------------------
// Show an on-page error banner
// ---------------------------------------------------------------------------
function showError(msg) {
    if ($errorBanner) {
        $errorBanner.textContent = msg;
        $errorBanner.style.display = 'block';
    }
}

function showLoadingSpinner(label) {
    if (!$loadingOverlay) return;
    const labelEl = $loadingOverlay.querySelector('.spinner-label');
    if (labelEl && label) labelEl.textContent = label;
    $loadingOverlay.style.display = 'flex';
}

function hideLoadingSpinner() {
    if ($loadingOverlay) $loadingOverlay.style.display = 'none';
}

async function fetchWithTimeout(url, timeoutMs, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...(options || {}), signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

function readStoredZipVersion() {
    try { return localStorage.getItem(ZIP_VERSION_KEY); } catch (_) { return null; }
}

function storeZipVersion(version) {
    if (!version) return;
    try { localStorage.setItem(ZIP_VERSION_KEY, version); } catch (_) { /* storage is optional */ }
}

async function fetchZipWithVersioning(zipUrl) {
    const stored = readStoredZipVersion();
    const response = await fetchWithTimeout(
        zipUrl, ZIP_FETCH_TIMEOUT_MS, { cache: 'no-cache' });
    let version = null;
    if (response.ok) {
        const etag = response.headers.get('ETag');
        const lastModified = response.headers.get('Last-Modified');
        if (etag) version = `etag:${etag}`;
        else if (lastModified) version = `last-modified:${lastModified}`;
    }
    console.log('[memes] images.zip',
        version === null ? 'version unknown'
            : (stored === version ? 'unchanged' : (stored ? 'changed' : 'first seen')),
        version || '');
    return { response, version };
}

function ensureJSZip() {
    if (window.JSZip) return Promise.resolve();
    if (jsZipPromise) return jsZipPromise;

    jsZipPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timer = setTimeout(() => fail(new Error('JSZip load timed out')), 15000);

        function fail(error) {
            clearTimeout(timer);
            jsZipPromise = null;
            if (script.parentNode) script.parentNode.removeChild(script);
            reject(error);
        }

        script.src = JSZIP_SRC;
        script.async = true;
        script.onload = () => { clearTimeout(timer); resolve(); };
        script.onerror = () => fail(new Error('JSZip failed to load'));
        document.head.appendChild(script);
    });

    return jsZipPromise;
}

function findZipEntry(zip, filename) {
    let entry = zip.file(filename);
    if (!entry) {
        for (const name of Object.keys(zip.files)) {
            if (name.endsWith(filename) && name.split('/').length <= 2) {
                entry = zip.file(name);
                break;
            }
        }
    }
    return entry || null;
}

// ---------------------------------------------------------------------------
// Build layout and re-render
// ---------------------------------------------------------------------------
function buildLayoutAndRender() {
    layout = allEntries;   // lightbox navigation order = shuffle order
    renderMosaic(allEntries);
}

// ---------------------------------------------------------------------------
// Render mosaic tiles into the DOM using CSS Flexbox wrap
// Each tile is pre-sized with known thumb dimensions so layout remains stable.
// Images are lazy-loaded via IntersectionObserver and unloaded when off-screen.
// ---------------------------------------------------------------------------
function renderMosaic(entries) {
    if (!$mosaic) return;

    // Destroy previous observer
    if (observer) {
        observer.disconnect();
        observer = null;
    }

    $mosaic.innerHTML = '';

    entries.forEach((entry, i) => {
        const img = document.createElement('img');

        // Pre-size the tile — layout stays fixed regardless of src state
        img.width  = entry.w;
        img.height = entry.h;
        img.style.width  = entry.w + 'px';
        img.style.height = entry.h + 'px';
        img.style.flexShrink = '0';

        // Start with transparent placeholder
        img.src = EMPTY_PLACEHOLDER;
        img.alt = entry.filename;
        img.draggable = false;
        img.style.cursor = 'pointer';
        img.style.opacity = '0';
        img.style.transition = 'opacity 0.35s ease';

        // Store the real thumb URL as a data attribute for lazy loading
        img.dataset.thumb = entry.thumb;
        img.dataset.index = i;
        img.dataset.loaded = '0';

        img.addEventListener('click', () => openLightbox(i));
        $mosaic.appendChild(img);
    });

    // Set up IntersectionObserver for lazy loading / unloading
    setupLazyLoader();
}

// ---------------------------------------------------------------------------
// IntersectionObserver — load thumbs when near viewport, unload when far away
// ---------------------------------------------------------------------------
function setupLazyLoader() {
    if (!$mosaic) return;

    observer = new IntersectionObserver((observed) => {
        observed.forEach((entry) => {
            const img = entry.target;

            if (entry.isIntersecting) {
                // Image is near or in the viewport — load real thumb if not already
                if (img.dataset.loaded !== '1') {
                    img.src = img.dataset.thumb;
                    img.onload = () => {
                        img.style.opacity = '1';   // fade in
                        img.dataset.loaded = '1';
                        img.onload = null;
                    };
                    img.onerror = () => {
                        img.style.opacity = '0.3';  // dim on error
                        img.dataset.loaded = '1';
                        img.onerror = null;
                    };
                }
            } else {
                // Image is fully off-screen — unload to free memory, keep placeholder
                if (img.dataset.loaded !== '0') {
                    img.src = EMPTY_PLACEHOLDER;
                    img.style.opacity = '0';
                    img.dataset.loaded = '0';
                    img.onload = null;
                    img.onerror = null;
                }
            }
        });
    }, {
        root: null,                       // viewport
        rootMargin: OBSERVER_ROOT_MARGIN, // preload 300px before entering
        threshold: 0,                     // trigger as soon as any pixel is visible
    });

    // Observe every mosaic image
    const imgs = $mosaic.querySelectorAll('img');
    imgs.forEach((img) => observer.observe(img));
}

// ---------------------------------------------------------------------------
// Lightbox
// ---------------------------------------------------------------------------
function openLightbox(index) {
    if (index < 0 || index >= layout.length) return;
    currentIdx = index;
    setLightboxDescriptionVisible(false);
    $lightbox.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    updateLightboxImage();
}

function closeLightbox() {
    $lightbox.style.display = 'none';
    document.body.style.overflow = '';
    currentIdx = -1;
    setLightboxDescriptionVisible(false);
    if ($lbSpinner) $lbSpinner.style.display = 'none';
}

function setLightboxDescriptionVisible(visible) {
    if (!$lbDescription || !$lbInfo) return;
    $lbDescription.hidden = !visible;
    $lbInfo.setAttribute('aria-expanded', String(visible));
    $lbInfo.title = visible ? 'Hide description' : 'Show description';
    $lbInfo.setAttribute(
        'aria-label', visible ? 'Hide description' : 'Show description');
}

function updateLightboxImage() {
    const entry = layout[currentIdx];
    if (!entry) return;

    // Show spinner, hide image until loaded
    if ($lbSpinner) $lbSpinner.style.display = 'block';
    $lbImg.style.opacity = '0';

    $lbImg.onload = () => {
        if ($lbSpinner) $lbSpinner.style.display = 'none';
        $lbImg.style.opacity = '1';
    };
    $lbImg.onerror = () => {
        if ($lbSpinner) $lbSpinner.style.display = 'none';
    };

    $lbImg.src = entry.full;
    $lbImg.alt = entry.filename;
    $lbCount.textContent = `${currentIdx + 1} / ${layout.length}`;
    if ($lbDescription && $lbInfo) {
        const descriptionWasVisible = !$lbDescription.hidden;
        $lbDescription.textContent = entry.description || '';
        $lbInfo.hidden = !$lbDescription.textContent;
        setLightboxDescriptionVisible(
            descriptionWasVisible && !$lbInfo.hidden);
    }
    preloadImage(currentIdx - 1);
    preloadImage(currentIdx + 1);
}

function showNext() {
    if (layout.length === 0) return;
    currentIdx = (currentIdx + 1) % layout.length;
    updateLightboxImage();
}

function showPrevious() {
    if (layout.length === 0) return;
    currentIdx = (currentIdx - 1 + layout.length) % layout.length;
    updateLightboxImage();
}

function preloadImage(idx) {
    if (idx < 0 || idx >= layout.length) return;
    const url = layout[idx].full;
    if (preloaded.has(url)) return;
    preloaded.add(url);
    const link = document.createElement('link');
    link.rel  = 'prefetch';
    link.href = url;
    document.head.appendChild(link);
}

function downloadCurrent() {
    const entry = layout[currentIdx];
    if (!entry) return;
    const a = document.createElement('a');
    a.href     = entry.full;
    a.download = entry.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// ---------------------------------------------------------------------------
// Search — filter images.json descriptions, with shareable hash routes
// ---------------------------------------------------------------------------
function isTextEntryFocused() {
    const element = document.activeElement;
    return !!element && (
        element.tagName === 'INPUT'
        || element.tagName === 'TEXTAREA'
        || element.isContentEditable
    );
}

function showSearchEmpty(show) {
    if ($searchEmpty) $searchEmpty.style.display = show ? 'flex' : 'none';
}

function setSearchShareVisible(show) {
    if ($searchShare) $searchShare.style.display = show ? '' : 'none';
}

function setSearchCount(count) {
    if (!$searchCount) return;
    const visible = Number.isInteger(count) && count > 0;
    $searchCount.hidden = !visible;
    $searchCount.textContent = visible ? `${count} images found` : '';
}

function openSearch(focusInput = true) {
    if (!$searchPanel) return;
    $searchPanel.classList.add('open');
    searchOpenedAt = Date.now();
    if (focusInput && $searchInput) $searchInput.focus();
}

function hideSearchPanel() {
    if ($searchPanel) $searchPanel.classList.remove('open');
    setSearchShareVisible(false);
    setSearchCount(0);
}

function clearSearchFilter() {
    if (!searchFilterActive) return;
    searchFilterActive = false;
    activeSearchQuery = null;
    layout = allEntries;
    renderMosaic(allEntries);
    document.title = `Tiles Fun - ${allEntries.length}`;
}

function sanitizeSearchString(value) {
    return String(value || '')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function applySearch(query, updateHistory = true) {
    if (!allEntries.length) return false;
    const sanitizedQuery = sanitizeSearchString(query);
    const normalizedQuery = normalizeSearchText(sanitizedQuery);
    if (!normalizedQuery) return false;

    const matches = allEntries.filter((entry) =>
        entry.normDescription.includes(normalizedQuery)
        || entry.normOriginalFilename.includes(normalizedQuery)
    );
    if (matches.length === 0) {
        showSearchEmpty(true);
        setSearchShareVisible(false);
        setSearchCount(0);
        return false;
    }

    showSearchEmpty(false);
    setSearchShareVisible(true);
    setSearchCount(matches.length);

    const hashTarget = `#${encodeURIComponent(sanitizedQuery)}`;
    if (updateHistory && location.hash !== hashTarget) {
        if (searchFilterActive && activeSearchQuery !== normalizedQuery) {
            history.replaceState(
                { ...(history.state || {}), search: true },
                '',
                location.hash
            );
        }
        history.pushState({ search: true }, '', hashTarget);
    }

    searchFilterActive = true;
    activeSearchQuery = normalizedQuery;
    layout = matches;
    renderMosaic(matches);
    document.title = `Tiles Fun - Search: ${matches.length} images found - ${sanitizedQuery}`;
    window.scrollTo(0, 0);
    return true;
}

function runSearch(updateHistory = true) {
    if (!$searchInput) return;
    const query = sanitizeSearchString($searchInput.value);
    if (!query) return;
    if (applySearch(query, updateHistory)
        && window.matchMedia
        && window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
        $searchInput.blur();
    }
}

function handleSearchHashChange() {
    let query;
    try {
        query = decodeURIComponent(location.hash.slice(1));
    } catch (_) {
        query = location.hash.slice(1);
    }

    if (!query) {
        if ($searchInput) $searchInput.value = '';
        clearSearchFilter();
        showSearchEmpty(false);
        hideSearchPanel();
        return;
    }

    if ($searchInput) $searchInput.value = query;
    openSearch(false);
    runSearch(false);
}

function closeSearch() {
    if (history.state && history.state.search && location.hash) {
        history.back();
        return;
    }
    if ($searchInput) $searchInput.value = '';
    clearSearchFilter();
    showSearchEmpty(false);
    hideSearchPanel();
    history.replaceState(null, '', location.pathname + location.search);
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) {
            // Fall back for browsers or contexts without clipboard permission.
        }
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
}

async function shareSearchResults() {
    if (typeof navigator.share === 'function') {
        try {
            await navigator.share({ title: document.title, url: window.location.href });
            return;
        } catch (error) {
            if (error && error.name === 'AbortError') return;
        }
    }
    const button = document.getElementById('search-share');
    if (!button) return;
    const originalText = button.textContent;
    button.textContent = await copyTextToClipboard(window.location.href)
        ? '✓ Copied!' : '✗ Copy failed';
    setTimeout(() => { button.textContent = originalText; }, 1500);
}

function setupSearch() {
    if (!$searchPanel || !$searchInput) return;

    document.getElementById('search-btn')?.addEventListener('click', () => runSearch());
    document.getElementById('search-clear')?.addEventListener('click', () => {
        $searchInput.value = '';
        setSearchShareVisible(false);
        setSearchCount(0);
        $searchInput.focus();
    });
    document.getElementById('search-close')?.addEventListener('click', closeSearch);
    document.getElementById('search-share')?.addEventListener('click', shareSearchResults);
    $searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            runSearch();
        }
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape'
            && $searchPanel.classList.contains('open')
            && currentIdx < 0) {
            event.preventDefault();
            closeSearch();
        }
    });
}

function setupMenu() {
    const menuToggle = document.getElementById('menu-toggle');
    const menuDropdown = document.getElementById('menu-dropdown');
    if (!menuToggle || !menuDropdown) return;

    const closeMenu = () => {
        menuDropdown.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
    };

    menuToggle.addEventListener('click', (event) => {
        event.stopPropagation();
        const open = menuDropdown.classList.toggle('open');
        menuToggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', (event) => {
        if (!menuDropdown.classList.contains('open')) return;
        if (event.target.closest('.menu-btn, .menu-dropdown')) return;
        closeMenu();
    });
    menuDropdown.addEventListener('click', (event) => {
        const item = event.target.closest('.menu-item');
        if (!item) return;
        closeMenu();
        if (item.dataset.action === 'search') openSearch();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && menuDropdown.classList.contains('open')) {
            closeMenu();
        }
        if (isTextEntryFocused() || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.code === 'KeyS' && currentIdx < 0) {
            event.preventDefault();
            closeMenu();
            openSearch();
        } else if (event.code === 'KeyH') {
            event.preventDefault();
            window.location.href = './';
        }
    });
}

// ---------------------------------------------------------------------------
// Swipe handlers (touch)
// ---------------------------------------------------------------------------
function setupSwipeHandlers() {
    if (!$lightbox) return;
    $lightbox.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    $lightbox.addEventListener('touchend', (e) => {
        if (currentIdx < 0) return;
        const endX = e.changedTouches[0]?.clientX || touchStartX;
        const dx = endX - touchStartX;
        if (Math.abs(dx) >= SWIPE_THRESHOLD) {
            dx < 0 ? showNext() : showPrevious();
        }
    });
}

// ---------------------------------------------------------------------------
// Keyboard handlers
// ---------------------------------------------------------------------------
function setupKeyboardHandlers() {
    document.addEventListener('keydown', (e) => {
        if (currentIdx < 0) return;
        switch (e.key) {
            case 'Escape':
                e.preventDefault();
                e.stopImmediatePropagation();
                closeLightbox();
                break;
            case 'ArrowRight': e.preventDefault(); showNext();       break;
            case 'ArrowLeft':  e.preventDefault(); showPrevious();   break;
        }
    });
}

// ---------------------------------------------------------------------------
// Fetch images.zip first; load JSZip only if the archive is available, then
// fall back to loose images.json for development and older deployments.
// ---------------------------------------------------------------------------
async function loadImages() {
    try {
        showLoadingSpinner('Loading images…');
        let raw = null;
        let zipFailure = null;

        try {
            const { response, version } = await fetchZipWithVersioning('./images.zip');
            if (response.ok) {
                showLoadingSpinner('Downloading images.zip…');
                const zipBlob = await response.blob();
                showLoadingSpinner('Unzipping…');
                await ensureJSZip();
                const zip = await JSZip.loadAsync(zipBlob);
                const imagesEntry = findZipEntry(zip, 'images.json');
                if (!imagesEntry) {
                    throw new Error('images.json not found inside images.zip');
                }
                raw = JSON.parse(await imagesEntry.async('string'));
                storeZipVersion(version);
                console.log(`[memes] Loaded images.json from images.zip (${Object.keys(raw).length} images)`);
            } else {
                zipFailure = new Error(`images.zip returned HTTP ${response.status}`);
            }
        } catch (zipError) {
            if (zipError instanceof SyntaxError) throw zipError;
            zipFailure = zipError;
            console.warn('[memes] images.zip unavailable:', zipError.message, '→ trying images.json');
        }

        if (raw === null) {
            showLoadingSpinner('Loading images.json…');
            try {
                const response = await fetchWithTimeout(
                    './images.json', JSON_FETCH_TIMEOUT_MS);
                if (!response.ok) {
                    throw new Error(`images.json returned HTTP ${response.status}`);
                }
                raw = await response.json();
                console.log('[memes] Loaded images.json');
            } catch (fallbackError) {
                if (zipFailure) {
                    throw new Error(
                        `images.zip could not be loaded (${zipFailure.message}); ` +
                        `images.json fallback failed (${fallbackError.message})`
                    );
                }
                throw fallbackError;
            }
        }

        allEntries = normaliseEntries(raw);
        if (allEntries.length === 0) {
            showError('images.json contains no entries.');
            return;
        }
        document.title = `Tiles Fun - ${allEntries.length}`;
        seededShuffle(hourlySeed(), allEntries);
        buildLayoutAndRender();
        handleSearchHashChange();
    } catch (err) {
        console.error(err);
        showError(`Could not load gallery data: ${err.message}`);
    } finally {
        hideLoadingSpinner();
    }
}

// ---------------------------------------------------------------------------
// Bootstrap — runs after DOM is ready
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    $mosaic      = document.getElementById('mosaic');
    $lightbox    = document.getElementById('lightbox');
    $lbImg       = document.getElementById('lb-img');
    $lbCount     = document.getElementById('lb-count');
    $lbSpinner   = document.getElementById('lb-spinner');
    $lbInfo      = document.getElementById('lb-info');
    $lbDescription = document.getElementById('lb-description');
    $errorBanner = document.getElementById('error-banner');
    $loadingOverlay = document.getElementById('loading-overlay');
    $searchPanel = document.getElementById('search-panel');
    $searchInput = document.getElementById('search-input');
    $searchEmpty = document.getElementById('search-empty');
    $searchShare = document.getElementById('search-share');
    $searchCount = document.getElementById('search-count');

    document.getElementById('lb-close')   ?.addEventListener('click', closeLightbox);
    document.getElementById('lb-prev')    ?.addEventListener('click', (e) => { e.stopPropagation(); showPrevious(); });
    document.getElementById('lb-next')    ?.addEventListener('click', (e) => { e.stopPropagation(); showNext(); });
    document.getElementById('lb-download')?.addEventListener('click', (e) => { e.stopPropagation(); downloadCurrent(); });
    $lbInfo?.addEventListener('click', (e) => {
        e.stopPropagation();
        setLightboxDescriptionVisible($lbDescription.hidden);
    });

    $lightbox?.addEventListener('click', (e) => {
        if (e.target !== $lbImg) closeLightbox();
    });
    $lbImg?.addEventListener('click', (e) => {
        e.stopPropagation();
        showNext();
    });

    setupKeyboardHandlers();
    setupSwipeHandlers();
    setupMenu();
    setupSearch();
    window.addEventListener('hashchange', handleSearchHashChange);

    loadImages();
});

