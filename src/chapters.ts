namespace ChapterVault {
    let toastTimer: number | undefined;

    export function showToast(message: string): void {
    els.toastMessage.textContent = message;
    els.toast.classList.remove('opacity-0');
    els.toast.classList.add('opacity-100');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        els.toast.classList.remove('opacity-100');
        els.toast.classList.add('opacity-0');
    }, 2400);
    }

    // Persistence
    export function saveToStorage(): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.chapters));
    } catch (err) {
        console.warn('localStorage save failed:', err);
    }
    }

    export function loadFromStorage(): void {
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

    export function sortChapters(): void {
    state.chapters.sort((a, b) => a.timestamp - b.timestamp);
    }

    // Compute filtered chapters
    export function getFilteredChapters(): (Chapter & { index: number })[] {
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
    export function renderTagFilterBar(): void {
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
    export function renderChapters(): void {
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
                <span class="text-[10px] font-mono text-indigo-300 shrink-0">#${ch.index}</span>
                <h4 class="text-xs font-semibold text-slate-100 truncate">${escapeHtml(ch.title)}</h4>
                <span class="text-[10px] font-mono text-slate-500 shrink-0">${formatTime(ch.timestamp)}</span>
                </div>
                ${editControls}
            </div>
            ${ch.comment ? `<p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed">${renderCommentWithClickableTags(ch.comment)}</p>` : ''}
            </article>
        `;
        })
        .join('');
    }

    // Render Active Chapter Spotlight Panel below video
    export function updateActiveChapterSpotlight(chapter: Chapter | null): void {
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

    export function handlePlaybackTimeUpdate(): void {
    const time = els.videoPlayer.currentTime || 0;

    if (state.chapters.length === 0) {
        els.currentTimeBadge.textContent = 'No chapter';
        return;
    }

    let current: Chapter | null = null;
    for (const chapter of state.chapters) {
        if (time >= chapter.timestamp) {
        current = chapter;
        } else {
        break;
        }
    }

    if (current && current.id !== state.activeChapterId && !els.playThroughChaptersToggle.checked) {
        const activeChapter = state.chapters.find((chapter) => chapter.id === state.activeChapterId);
        if (activeChapter) {
        els.videoPlayer.currentTime = activeChapter.timestamp;
        return;
        }
    }

    els.currentTimeBadge.textContent = current
        ? `Chapter ${state.chapters.findIndex((chapter) => chapter.id === current?.id) + 1}`
        : 'Before chapters';

    if (current && current.id !== state.activeChapterId) {
        state.activeChapterId = current.id;
        renderChapters();
        updateActiveChapterSpotlight(current);
        if (state.mode === 'edit') populateChapterEditor(current);

        const cardEl = els.chapterList.querySelector(`[data-chapter-id="${current.id}"]`);
        if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    }

    export function handlePlaybackEnded(): void {
    if (els.playThroughChaptersToggle.checked) return;

    const activeChapter = state.chapters.find((chapter) => chapter.id === state.activeChapterId);
    if (!activeChapter) return;

    els.videoPlayer.currentTime = activeChapter.timestamp;
    els.videoPlayer.play().catch(() => {});
    }

    export function renderAll(): void {
    sortChapters();
    renderTagFilterBar();
    renderChapters();
    const active = state.chapters.find((c) => c.id === state.activeChapterId);
    updateActiveChapterSpotlight(active ?? null);
    els.currentTimeBadge.textContent = active
        ? `Chapter ${state.chapters.findIndex((c) => c.id === active.id) + 1}`
        : 'No chapter';
    }

    // Actions
    export function toggleTagFilter(tag: string): void {
    const clean = tag.toLowerCase();
    if (state.selectedTags.has(clean)) {
        state.selectedTags.delete(clean);
    } else {
        state.selectedTags.add(clean);
    }
    renderTagFilterBar();
    renderChapters();
    }

    export function clearAllFilters(): void {
    state.selectedTags.clear();
    state.searchQuery = '';
    els.searchInput.value = '';
    renderTagFilterBar();
    renderChapters();
    }

    export function jumpToChapter(chapterId: string, autoPlay = true): void {
    const ch = state.chapters.find((c) => c.id === chapterId);
    if (!ch) return;
    state.activeChapterId = ch.id;
    els.currentTimeBadge.textContent = `Chapter ${state.chapters.findIndex((chapter) => chapter.id === ch.id) + 1}`;
    if (!els.videoPlayer.classList.contains('hidden')) {
        els.videoPlayer.currentTime = ch.timestamp;
        if (autoPlay) els.videoPlayer.play().catch(() => {});
    }
    renderChapters();
    updateActiveChapterSpotlight(ch);
    if (state.mode === 'edit') populateChapterEditor(ch);
    }

    export function jumpRelativeChapter(delta: number): void {
    const list = getFilteredChapters();
    if (list.length === 0) return;
    const idx = list.findIndex((c) => c.id === state.activeChapterId);
    let targetIdx = idx === -1 ? 0 : idx + delta;
    targetIdx = Math.max(0, Math.min(list.length - 1, targetIdx));
    jumpToChapter(list[targetIdx].id, true);
    }

    export function setMode(mode: AppMode): void {
    state.mode = mode;
    const isEdit = mode === 'edit';
    els.authorFormContainer.classList.toggle('hidden', !isEdit);
    els.btnAddAtCurrentTime.classList.toggle('hidden', !isEdit);
    if (isEdit) {
        const active = state.chapters.find((chapter) => chapter.id === state.activeChapterId);
        if (active) populateChapterEditor(active);
        else resetForm();
    }

    els.btnModeEdit.className = isEdit
        ? 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 bg-emerald-600 text-white shadow-sm'
        : 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-100';

    els.btnModeReview.className = !isEdit
        ? 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 bg-indigo-600 text-white shadow-sm'
        : 'px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 text-slate-400 hover:text-slate-100';

    renderChapters();
    }

    function populateChapterEditor(chapter: Chapter): void {
    const index = state.chapters.findIndex((item) => item.id === chapter.id) + 1;
    els.editChapterId.value = chapter.id;
    els.inputTimestamp.value = formatTime(chapter.timestamp);
    els.inputTitle.value = chapter.title;
    els.inputComment.value = chapter.comment || '';
    els.inputTags.value = (chapter.tags || []).join(', ');
    els.chapterMetadataFields.classList.add('hidden');
    els.inputTimestamp.required = false;
    els.inputTitle.required = false;
    els.btnCancelEdit.classList.remove('hidden');
    els.formHeading.textContent = `Chapter ${index} Comments`;
    els.btnSaveChapter.textContent = 'Save Comments';
    }

    export function resetForm(): void {
    els.editChapterId.value = '';
    els.inputTimestamp.value = '';
    els.inputTitle.value = '';
    els.inputComment.value = '';
    els.inputTags.value = '';
    els.chapterMetadataFields.classList.remove('hidden');
    els.inputTimestamp.required = true;
    els.inputTitle.required = true;
    els.btnCancelEdit.classList.add('hidden');
    els.formHeading.textContent = '+ Add New Chapter';
    els.btnSaveChapter.textContent = 'Add Chapter';
    }

    export function updateChapterComment(chapterId: string, comment: string, extraTags: string): boolean {
    const chapter = state.chapters.find((item) => item.id === chapterId);
    if (!chapter) return false;
    chapter.comment = comment;
    chapter.tags = extractTags(comment, extraTags);
    return true;
    }

    export function startEditingChapter(id: string): void {
    const ch = state.chapters.find((c) => c.id === id);
    if (!ch) return;
    state.activeChapterId = ch.id;
    setMode('edit');
    updateActiveChapterSpotlight(ch);
    els.inputComment.focus();
    }
}
