(() => {
    'use strict';

    const STORAGE_KEY = 'chaptervault_studio_data_v1';

    // App State (clean empty slate for a new project)
    const state = {
    chapters: [],
    mode: 'review', // 'review' | 'edit'
    selectedTags: new Set(),
    matchMode: 'ANY', // 'ANY' | 'ALL'
    searchQuery: '',
    activeChapterId: null,
    currentVideoUrl: null,
    };

    // DOM References
    const els = {
    videoPlayer: document.getElementById('videoPlayer'),
    videoEmptyState: document.getElementById('videoEmptyState'),
    videoDropZone: document.getElementById('videoDropZone'),
    loadedVideoName: document.getElementById('loadedVideoName'),
    videoFileInput: document.getElementById('videoFileInput'),
    dataFileInput: document.getElementById('dataFileInput'),
    btnModeReview: document.getElementById('btnModeReview'),
    btnModeEdit: document.getElementById('btnModeEdit'),
    authorFormContainer: document.getElementById('authorFormContainer'),
    chapterForm: document.getElementById('chapterForm'),
    formHeading: document.getElementById('formHeading'),
    editChapterId: document.getElementById('editChapterId'),
    inputTimestamp: document.getElementById('inputTimestamp'),
    inputTitle: document.getElementById('inputTitle'),
    inputComment: document.getElementById('inputComment'),
    inputTags: document.getElementById('inputTags'),
    btnCancelEdit: document.getElementById('btnCancelEdit'),
    btnUseCurrentTime: document.getElementById('btnUseCurrentTime'),
    btnAddAtCurrentTime: document.getElementById('btnAddAtCurrentTime'),
    chapterList: document.getElementById('chapterList'),
    chapterCountBadge: document.getElementById('chapterCountBadge'),
    tagFilterBar: document.getElementById('tagFilterBar'),
    searchInput: document.getElementById('searchInput'),
    btnClearFilters: document.getElementById('btnClearFilters'),
    btnToggleMatchAll: document.getElementById('btnToggleMatchAll'),
    matchModeLabel: document.getElementById('matchModeLabel'),
    activeChapterNum: document.getElementById('activeChapterNum'),
    activeChapterTime: document.getElementById('activeChapterTime'),
    activeChapterTitle: document.getElementById('activeChapterTitle'),
    activeChapterComment: document.getElementById('activeChapterComment'),
    activeChapterTags: document.getElementById('activeChapterTags'),
    currentTimeBadge: document.getElementById('currentTimeBadge'),
    playbackSpeed: document.getElementById('playbackSpeed'),
    autoScrollToggle: document.getElementById('autoScrollToggle'),
    btnPrevChapter: document.getElementById('btnPrevChapter'),
    btnNextChapter: document.getElementById('btnNextChapter'),
    btnOpenVideoModal: document.getElementById('btnOpenVideoModal'),
    btnCloseVideoModal: document.getElementById('btnCloseVideoModal'),
    videoModal: document.getElementById('videoModal'),
    btnModalPickFile: document.getElementById('btnModalPickFile'),
    btnPickLocalVideo: document.getElementById('btnPickLocalVideo'),
    directVideoUrl: document.getElementById('directVideoUrl'),
    btnLoadUrl: document.getElementById('btnLoadUrl'),
    btnEmptyImportData: document.getElementById('btnEmptyImportData'),
    btnExportJson: document.getElementById('btnExportJson'),
    btnImportData: document.getElementById('btnImportData'),
    btnShortcuts: document.getElementById('btnShortcuts'),
    btnCloseShortcuts: document.getElementById('btnCloseShortcuts'),
    shortcutsModal: document.getElementById('shortcutsModal'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
    };

    // Time formatting & parsing helpers
    function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`;
    }

    function parseTimestamp(str) {
    if (typeof str === 'number') return Math.max(0, Math.floor(str));
    const clean = String(str || '').trim();
    if (/^\d+$/.test(clean)) return parseInt(clean, 10);
    const parts = clean.split(':').map((p) => parseInt(p, 10));
    if (parts.some(isNaN)) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
    }

    // Normalize a tag so it keeps its semantic prefix (#, @, or /)
    function normalizeTag(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean.startsWith('#') || clean.startsWith('@') || clean.startsWith('/')) {
        return clean;
    }
    return `#${clean}`;
    }

    // Color-coded badge classes based on semantic prefix
    function getTagBadgeClasses(tag, isActive = false) {
    const prefix = (tag || '')[0];
    if (prefix === '@') {
        return isActive
        ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/70 ring-1 ring-emerald-500/40'
        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30';
    }
    if (prefix === '/') {
        return isActive
        ? 'bg-amber-500/30 text-amber-200 border-amber-400/70 ring-1 ring-amber-500/40'
        : 'bg-amber-500/20 text-amber-300 border-amber-500/30 hover:bg-amber-500/30';
    }
    return isActive
        ? 'bg-indigo-500/30 text-indigo-200 border-indigo-400/70 ring-1 ring-indigo-500/40'
        : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/30';
    }

    // URL-safe extraction of #, @, and / tags from comment + extra tags input
    function extractTags(commentText, extraTagsStr) {
    const set = new Set();
    // Only match #, @, or / at start of text or immediately after whitespace (ignores URLs like https://...)
    const tagRegex = /(?:^|\s)([#@/][a-zA-Z0-9_-]+)/g;
    let match;
    while ((match = tagRegex.exec(commentText || '')) !== null) {
        set.add(match[1].toLowerCase());
    }
    if (extraTagsStr) {
        extraTagsStr
        .split(/[\s,]+/)
        .map(normalizeTag)
        .filter(Boolean)
        .forEach((t) => set.add(t));
    }
    return Array.from(set);
    }

    function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
    }

    // Convert #, @, and / tags inside a comment into clickable color-coded pills (URL-safe)
    function renderCommentWithClickableTags(comment) {
    const escaped = escapeHtml(comment || '');
    return escaped.replace(/(^|\s)([#@/][a-zA-Z0-9_-]+)/g, (_, lead, tag) => {
        const lower = tag.toLowerCase();
        const isSelected = state.selectedTags.has(lower);
        const cls = getTagBadgeClasses(lower, isSelected);
        return `${lead}<button type="button" data-inline-tag="${escapeHtml(lower)}" class="inline-tag inline-flex items-center px-1.5 py-0.25 mx-0.5 rounded-full text-[10px] font-medium border transition ${cls}">${escapeHtml(tag)}</button>`;
    });
    }

    function showToast(message) {
    els.toastMessage.textContent = message;
    els.toast.classList.remove('opacity-0');
    els.toast.classList.add('opacity-100');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
        els.toast.classList.remove('opacity-100');
        els.toast.classList.add('opacity-0');
    }, 2400);
    }

    // Persistence
    function saveToStorage() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.chapters));
    } catch (err) {
        console.warn('localStorage save failed:', err);
    }
    }

    function loadFromStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            state.chapters = parsed;
            return;
        }
        }
    } catch (err) {
        console.warn('localStorage load failed:', err);
    }
    state.chapters = [];
    }

    function sortChapters() {
    state.chapters.sort((a, b) => a.timestamp - b.timestamp);
    }

    // Compute filtered chapters
    function getFilteredChapters() {
    const q = state.searchQuery.trim().toLowerCase();
    const activeTags = Array.from(state.selectedTags);

    return state.chapters
        .map((ch, idx) => ({ ...ch, index: idx + 1 }))
        .filter((ch) => {
        // Tag filter
        if (activeTags.length > 0) {
            const chTags = new Set((ch.tags || []).map((t) => t.toLowerCase()));
            if (state.matchMode === 'ALL') {
            if (!activeTags.every((t) => chTags.has(t))) return false;
            } else {
            if (!activeTags.some((t) => chTags.has(t))) return false;
            }
        }
        // Search filter
        if (q) {
            const hay = `${ch.index} ${ch.title} ${ch.comment} ${(ch.tags || []).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
        });
    }

    // Render Tag Filter Bar with counts
    function renderTagFilterBar() {
    const counts = new Map();
    state.chapters.forEach((ch) => {
        (ch.tags || []).forEach((tag) => {
        const key = normalizeTag(tag);
        if (!key) return;
        counts.set(key, (counts.get(key) || 0) + 1);
        });
    });

    const sortedTags = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

    if (sortedTags.length === 0) {
        els.tagFilterBar.innerHTML = '<span class="text-[11px] text-slate-500 italic">No tags yet. Add #thing-event, @person, or /action in chapter comments.</span>';
        return;
    }

    els.tagFilterBar.innerHTML = sortedTags
        .map(([tag, count]) => {
        const isActive = state.selectedTags.has(tag);
        const cls = getTagBadgeClasses(tag, isActive);
        return `<button type="button" data-filter-tag="${escapeHtml(tag)}" class="px-2 py-0.5 rounded-full text-[11px] font-medium border transition flex items-center gap-1 ${cls}">
            <span>${escapeHtml(tag)}</span>
            <span class="font-mono text-[10px] opacity-75">(${count})</span>
        </button>`;
        })
        .join('');
    }

    // Render Chapter Sidebar List
    function renderChapters() {
    const filtered = getFilteredChapters();
    els.chapterCountBadge.textContent =
        filtered.length === state.chapters.length
        ? `${state.chapters.length}`
        : `${filtered.length} / ${state.chapters.length}`;

    const hasFilters = state.selectedTags.size > 0 || state.searchQuery.trim().length > 0;
    els.btnClearFilters.classList.toggle('hidden', !hasFilters);

    if (filtered.length === 0) {
        if (state.chapters.length === 0) {
        els.chapterList.innerHTML = `
            <div class="text-center py-12 px-5 space-y-2.5">
            <div class="w-10 h-10 rounded-xl bg-studio-800/80 border border-studio-700 flex items-center justify-center mx-auto text-slate-400">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h10" />
                </svg>
            </div>
            <p class="text-xs font-semibold text-slate-200">No chapters yet</p>
            <p class="text-[11px] text-slate-400 leading-relaxed max-w-[260px] mx-auto">
                Load a video and switch to <span class="text-emerald-400 font-medium">Author / Edit</span> mode to add your first chapter, or import an existing <code class="font-mono text-slate-300">chapters.json</code> / CSV file.
            </p>
            </div>`;
        } else {
        els.chapterList.innerHTML = `
            <div class="text-center py-10 px-4">
            <p class="text-xs text-slate-400 mb-2">No chapters match your current filters.</p>
            ${hasFilters ? '<button type="button" id="btnEmptyClearFilters" class="text-xs text-indigo-400 hover:text-indigo-300 underline">Clear filters</button>' : ''}
            </div>`;
        const btn = document.getElementById('btnEmptyClearFilters');
        if (btn) btn.addEventListener('click', clearAllFilters);
        }
        return;
    }

    const isEdit = state.mode === 'edit';

    els.chapterList.innerHTML = filtered
        .map((ch) => {
        const isActive = ch.id === state.activeChapterId;
        const tagsHtml = (ch.tags || [])
            .map((rawTag) => {
            const tag = normalizeTag(rawTag);
            const selected = state.selectedTags.has(tag);
            const cls = getTagBadgeClasses(tag, selected);
            return `<button type="button" data-inline-tag="${escapeHtml(tag)}" class="px-1.5 py-0.5 rounded-full text-[10px] font-medium transition border ${cls}">${escapeHtml(tag)}</button>`;
            })
            .join('');

        const editControls = isEdit
            ? `<div class="flex items-center gap-1 ml-2 shrink-0">
                <button type="button" data-edit-id="${ch.id}" class="p-1 rounded hover:bg-studio-700 text-slate-400 hover:text-indigo-300 transition" title="Edit chapter">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                </button>
                <button type="button" data-delete-id="${ch.id}" class="p-1 rounded hover:bg-studio-700 text-slate-400 hover:text-rose-400 transition" title="Delete chapter">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
            </div>`
            : '';

        return `
            <article data-chapter-id="${ch.id}" class="chapter-card cursor-pointer rounded-xl p-3 border border-studio-800 bg-studio-900/90 hover:border-studio-600 transition-all ${isActive ? 'chapter-active' : ''}">
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                <span class="font-mono text-[10px] font-semibold text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 px-1.5 py-0.5 rounded shrink-0">
                    ${formatTime(ch.timestamp)}
                </span>
                <span class="text-[10px] font-mono text-slate-500 shrink-0">#${ch.index}</span>
                <h4 class="text-xs font-semibold text-slate-100 truncate">${escapeHtml(ch.title)}</h4>
                </div>
                ${editControls}
            </div>
            ${ch.comment ? `<p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed">${renderCommentWithClickableTags(ch.comment)}</p>` : ''}
            ${tagsHtml ? `<div class="flex flex-wrap gap-1 mt-2">${tagsHtml}</div>` : ''}
            </article>
        `;
        })
        .join('');
    }

    // Render Active Chapter Spotlight Panel below video
    function updateActiveChapterSpotlight(chapter) {
    if (!chapter) {
        els.activeChapterNum.textContent = 'Chapter —';
        els.activeChapterTime.textContent = '00:00';
        els.activeChapterTitle.textContent = 'Select a chapter to begin reviewing';
        els.activeChapterComment.textContent = 'Click any chapter in the sidebar to jump straight to that moment, or click any #tag to filter.';
        els.activeChapterTags.innerHTML = '';
        return;
    }
    const idx = state.chapters.findIndex((c) => c.id === chapter.id) + 1;
    els.activeChapterNum.textContent = `Chapter ${idx}`;
    els.activeChapterTime.textContent = formatTime(chapter.timestamp);
    els.activeChapterTitle.textContent = chapter.title;
    els.activeChapterComment.innerHTML = renderCommentWithClickableTags(chapter.comment || '');
    els.activeChapterTags.innerHTML = (chapter.tags || [])
        .map((rawTag) => {
        const tag = normalizeTag(rawTag);
        const selected = state.selectedTags.has(tag);
        const cls = getTagBadgeClasses(tag, selected);
        return `<button type="button" data-inline-tag="${escapeHtml(tag)}" class="px-2 py-0.5 rounded-full text-[11px] font-medium border transition ${cls}">${escapeHtml(tag)}</button>`;
        })
        .join('');
    }

    function renderAll() {
    sortChapters();
    renderTagFilterBar();
    renderChapters();
    const active = state.chapters.find((c) => c.id === state.activeChapterId);
    updateActiveChapterSpotlight(active || null);
    }

    // Actions
    function toggleTagFilter(tag) {
    const clean = tag.toLowerCase();
    if (state.selectedTags.has(clean)) {
        state.selectedTags.delete(clean);
    } else {
        state.selectedTags.add(clean);
    }
    renderTagFilterBar();
    renderChapters();
    }

    function clearAllFilters() {
    state.selectedTags.clear();
    state.searchQuery = '';
    els.searchInput.value = '';
    renderTagFilterBar();
    renderChapters();
    }

    function jumpToChapter(chapterId, autoPlay = true) {
    const ch = state.chapters.find((c) => c.id === chapterId);
    if (!ch) return;
    state.activeChapterId = ch.id;
    if (!els.videoPlayer.classList.contains('hidden')) {
        els.videoPlayer.currentTime = ch.timestamp;
        if (autoPlay) els.videoPlayer.play().catch(() => {});
    } else {
        els.currentTimeBadge.textContent = formatTime(ch.timestamp);
    }
    renderChapters();
    updateActiveChapterSpotlight(ch);
    }

    function jumpRelativeChapter(delta) {
    const list = getFilteredChapters();
    if (list.length === 0) return;
    const idx = list.findIndex((c) => c.id === state.activeChapterId);
    let targetIdx = idx === -1 ? 0 : idx + delta;
    targetIdx = Math.max(0, Math.min(list.length - 1, targetIdx));
    jumpToChapter(list[targetIdx].id, true);
    }

    function setMode(mode) {
    state.mode = mode;
    const isEdit = mode === 'edit';
    els.authorFormContainer.classList.toggle('hidden', !isEdit);
    els.btnAddAtCurrentTime.classList.toggle('hidden', !isEdit);

    els.btnModeEdit.className = isEdit
        ? 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 bg-emerald-600 text-white shadow-sm'
        : 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-100';

    els.btnModeReview.className = !isEdit
        ? 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 bg-indigo-600 text-white shadow-sm'
        : 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-100';

    renderChapters();
    }

    function resetForm() {
    els.editChapterId.value = '';
    els.inputTimestamp.value = '';
    els.inputTitle.value = '';
    els.inputComment.value = '';
    els.inputTags.value = '';
    els.btnCancelEdit.classList.add('hidden');
    els.formHeading.textContent = '+ Add New Chapter';
    }

    function startEditingChapter(id) {
    const ch = state.chapters.find((c) => c.id === id);
    if (!ch) return;
    setMode('edit');
    els.editChapterId.value = ch.id;
    els.inputTimestamp.value = formatTime(ch.timestamp);
    els.inputTitle.value = ch.title;
    els.inputComment.value = ch.comment || '';
    els.inputTags.value = (ch.tags || []).join(', ');
    els.btnCancelEdit.classList.remove('hidden');
    els.formHeading.textContent = 'Editing Chapter';
    els.inputTitle.focus();
    }

    function loadLocalVideoFile(file) {
    if (!file) return;
    if (state.currentVideoUrl && state.currentVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.currentVideoUrl);
    }
    const url = URL.createObjectURL(file);
    state.currentVideoUrl = url;
    els.videoPlayer.src = url;
    els.videoPlayer.classList.remove('hidden');
    els.videoEmptyState.classList.add('hidden');
    els.loadedVideoName.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB • Local)`;
    els.videoModal.classList.add('hidden');
    showToast(`Loaded "${file.name}" locally`);
    }

    function loadDirectVideoUrl(url) {
    const clean = (url || '').trim();
    if (!clean) return;
    if (state.currentVideoUrl && state.currentVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.currentVideoUrl);
    }
    state.currentVideoUrl = clean;
    els.videoPlayer.src = clean;
    els.videoPlayer.classList.remove('hidden');
    els.videoEmptyState.classList.add('hidden');
    els.loadedVideoName.textContent = `Direct Link: ${clean.slice(0, 48)}${clean.length > 48 ? '...' : ''}`;
    els.videoModal.classList.add('hidden');
    showToast('Loaded video URL');
    }

    // Import / Export
    function exportJson() {
    const payload = {
        app: 'ChapterVault',
        version: 1,
        exportedAt: new Date().toISOString(),
        chapters: state.chapters,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chapters.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Exported chapters.json');
    }

    function parseCsvLine(line) {
    const result = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
        } else {
            inQuotes = !inQuotes;
        }
        } else if (ch === ',' && !inQuotes) {
        result.push(cur);
        cur = '';
        } else {
        cur += ch;
        }
    }
    result.push(cur);
    return result;
    }

    function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const text = String(e.target.result || '');
        try {
        if (file.name.toLowerCase().endsWith('.csv')) {
            const lines = text.split(/\r?\n/).filter((l) => l.trim());
            if (lines.length === 0) throw new Error('Empty CSV file');
            const startIdx = /timestamp|time/i.test(lines[0]) ? 1 : 0;
            const imported = [];
            for (let i = startIdx; i < lines.length; i++) {
            const cols = parseCsvLine(lines[i]);
            if (cols.length < 2) continue;
            const ts = parseTimestamp(cols[0]);
            const title = (cols[1] || `Chapter ${i}`).trim();
            const comment = (cols[2] || '').trim();
            const extraTags = (cols[3] || '').trim();
            imported.push({
                id: `ch-${Date.now()}-${i}`,
                timestamp: ts,
                title,
                comment,
                tags: extractTags(comment, extraTags),
            });
            }
            if (imported.length === 0) throw new Error('No valid rows found');
            state.chapters = imported;
            showToast(`Imported ${imported.length} chapters from CSV`);
        } else {
            const parsed = JSON.parse(text);
            const list = Array.isArray(parsed) ? parsed : parsed.chapters;
            if (!Array.isArray(list)) throw new Error('Invalid JSON structure');
            state.chapters = list.map((item, i) => ({
            id: item.id || `ch-${Date.now()}-${i}`,
            timestamp: parseTimestamp(item.timestamp),
            title: String(item.title || `Chapter ${i + 1}`),
            comment: String(item.comment || ''),
            tags: Array.isArray(item.tags) && item.tags.length > 0
                ? Array.from(new Set([...item.tags.map((t) => String(t).toLowerCase()), ...extractTags(item.comment, '')]))
                : extractTags(item.comment, ''),
            }));
            showToast(`Imported ${state.chapters.length} chapters from JSON`);
        }
        state.selectedTags.clear();
        saveToStorage();
        renderAll();
        } catch (err) {
        showToast(`Import error: ${err.message}`);
        }
    };
    reader.readAsText(file);
    }

    // EVENT LISTENERS
    els.btnModeReview.addEventListener('click', () => setMode('review'));
    els.btnModeEdit.addEventListener('click', () => setMode('edit'));

    els.btnOpenVideoModal.addEventListener('click', () => els.videoModal.classList.remove('hidden'));
    els.btnCloseVideoModal.addEventListener('click', () => els.videoModal.classList.add('hidden'));
    els.videoModal.addEventListener('click', (e) => {
    if (e.target === els.videoModal) els.videoModal.classList.add('hidden');
    });

    els.btnPickLocalVideo.addEventListener('click', () => els.videoFileInput.click());
    els.btnModalPickFile.addEventListener('click', () => els.videoFileInput.click());
    els.videoFileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) loadLocalVideoFile(e.target.files[0]);
    });
    els.btnLoadUrl.addEventListener('click', () => loadDirectVideoUrl(els.directVideoUrl.value));

    els.btnEmptyImportData.addEventListener('click', () => els.dataFileInput.click());

    // Drag & Drop video loading
    ['dragenter', 'dragover'].forEach((evt) => {
    els.videoDropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.videoDropZone.classList.add('drop-active');
    });
    });
    ['dragleave', 'drop'].forEach((evt) => {
    els.videoDropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.videoDropZone.classList.remove('drop-active');
    });
    });
    els.videoDropZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('video/')) {
        loadLocalVideoFile(file);
    }
    });

    // Import / Export
    els.btnExportJson.addEventListener('click', exportJson);
    els.btnImportData.addEventListener('click', () => els.dataFileInput.click());
    els.dataFileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleImportFile(e.target.files[0]);
    e.target.value = '';
    });

    // Shortcuts modal
    els.btnShortcuts.addEventListener('click', () => els.shortcutsModal.classList.remove('hidden'));
    els.btnCloseShortcuts.addEventListener('click', () => els.shortcutsModal.classList.add('hidden'));
    els.shortcutsModal.addEventListener('click', (e) => {
    if (e.target === els.shortcutsModal) els.shortcutsModal.classList.add('hidden');
    });

    // Search & Filter
    els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderChapters();
    });
    els.btnClearFilters.addEventListener('click', clearAllFilters);
    els.btnToggleMatchAll.addEventListener('click', () => {
    state.matchMode = state.matchMode === 'ANY' ? 'ALL' : 'ANY';
    els.matchModeLabel.textContent = state.matchMode;
    renderChapters();
    });

    // Tag filter bar click delegation
    els.tagFilterBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter-tag]');
    if (btn) toggleTagFilter(btn.dataset.filterTag);
    });

    // Chapter list click delegation (jump, inline tag, edit, delete)
    els.chapterList.addEventListener('click', (e) => {
    const tagBtn = e.target.closest('[data-inline-tag]');
    if (tagBtn) {
        e.stopPropagation();
        toggleTagFilter(tagBtn.dataset.inlineTag);
        return;
    }
    const editBtn = e.target.closest('[data-edit-id]');
    if (editBtn) {
        e.stopPropagation();
        startEditingChapter(editBtn.dataset.editId);
        return;
    }
    const delBtn = e.target.closest('[data-delete-id]');
    if (delBtn) {
        e.stopPropagation();
        const id = delBtn.dataset.deleteId;
        state.chapters = state.chapters.filter((c) => c.id !== id);
        if (state.activeChapterId === id) state.activeChapterId = null;
        saveToStorage();
        renderAll();
        showToast('Chapter deleted');
        return;
    }
    const card = e.target.closest('[data-chapter-id]');
    if (card) {
        jumpToChapter(card.dataset.chapterId, true);
    }
    });

    // Inline tag clicks inside active chapter spotlight
    els.activeChapterPanel = document.getElementById('activeChapterPanel');
    els.activeChapterPanel.addEventListener('click', (e) => {
    const tagBtn = e.target.closest('[data-inline-tag]');
    if (tagBtn) toggleTagFilter(tagBtn.dataset.inlineTag);
    });

    // Author Form
    els.btnUseCurrentTime.addEventListener('click', () => {
    const t = els.videoPlayer.currentTime || 0;
    els.inputTimestamp.value = formatTime(t);
    });
    els.btnAddAtCurrentTime.addEventListener('click', () => {
    resetForm();
    els.inputTimestamp.value = formatTime(els.videoPlayer.currentTime || 0);
    els.inputTitle.focus();
    });
    els.btnCancelEdit.addEventListener('click', resetForm);

    els.chapterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const ts = parseTimestamp(els.inputTimestamp.value);
    const title = els.inputTitle.value.trim();
    const comment = els.inputComment.value.trim();
    const tags = extractTags(comment, els.inputTags.value);
    const editId = els.editChapterId.value;

    if (!title) return;

    if (editId) {
        const idx = state.chapters.findIndex((c) => c.id === editId);
        if (idx !== -1) {
        state.chapters[idx] = { ...state.chapters[idx], timestamp: ts, title, comment, tags };
        state.activeChapterId = editId;
        showToast('Chapter updated');
        }
    } else {
        const newCh = {
        id: `ch-${Date.now()}`,
        timestamp: ts,
        title,
        comment,
        tags,
        };
        state.chapters.push(newCh);
        state.activeChapterId = newCh.id;
        showToast('Chapter added');
    }
    resetForm();
    saveToStorage();
    renderAll();
    });

    // Playback controls
    els.playbackSpeed.addEventListener('change', (e) => {
    els.videoPlayer.playbackRate = parseFloat(e.target.value) || 1;
    });
    els.btnPrevChapter.addEventListener('click', () => jumpRelativeChapter(-1));
    els.btnNextChapter.addEventListener('click', () => jumpRelativeChapter(1));

    // Track video playback to highlight active chapter
    els.videoPlayer.addEventListener('timeupdate', () => {
    const t = els.videoPlayer.currentTime || 0;
    els.currentTimeBadge.textContent = formatTime(t);

    if (state.chapters.length === 0) return;
    let current = null;
    for (let i = 0; i < state.chapters.length; i++) {
        if (t >= state.chapters[i].timestamp) {
        current = state.chapters[i];
        } else {
        break;
        }
    }
    if (current && current.id !== state.activeChapterId) {
        state.activeChapterId = current.id;
        renderChapters();
        updateActiveChapterSpotlight(current);

        if (els.autoScrollToggle.checked) {
        const cardEl = els.chapterList.querySelector(`[data-chapter-id="${current.id}"]`);
        if (cardEl) {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        }
    }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (e.code === 'Space' && !els.videoPlayer.classList.contains('hidden')) {
        e.preventDefault();
        if (els.videoPlayer.paused) els.videoPlayer.play().catch(() => {});
        else els.videoPlayer.pause();
    } else if (e.code === 'ArrowLeft' && !els.videoPlayer.classList.contains('hidden')) {
        e.preventDefault();
        els.videoPlayer.currentTime = Math.max(0, els.videoPlayer.currentTime - 5);
    } else if (e.code === 'ArrowRight' && !els.videoPlayer.classList.contains('hidden')) {
        e.preventDefault();
        els.videoPlayer.currentTime = Math.min(els.videoPlayer.duration || Infinity, els.videoPlayer.currentTime + 5);
    } else if (e.key === '[' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        jumpRelativeChapter(-1);
    } else if (e.key === ']' || e.key.toLowerCase() === 'n') {
        e.preventDefault();
        jumpRelativeChapter(1);
    }
    });

    // Initialize app
    loadFromStorage();
    if (state.chapters.length > 0) {
    state.activeChapterId = state.chapters[0].id;
    }
    renderAll();
})();