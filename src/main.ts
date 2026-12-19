namespace ChapterVault {
  export function initializeApp(): void {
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
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (file) loadLocalVideoFile(file);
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
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) handleImportFile(file);
    input.value = '';
    });

    // Shortcuts modal
    els.btnShortcuts.addEventListener('click', () => els.shortcutsModal.classList.remove('hidden'));
    els.btnCloseShortcuts.addEventListener('click', () => els.shortcutsModal.classList.add('hidden'));
    els.shortcutsModal.addEventListener('click', (e) => {
    if (e.target === els.shortcutsModal) els.shortcutsModal.classList.add('hidden');
    });

    // Search & Filter
    els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = (e.currentTarget as HTMLInputElement).value;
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
    const btn = (e.target as Element).closest<HTMLElement>('[data-filter-tag]');
    if (btn) toggleTagFilter(btn.dataset.filterTag ?? '');
    });

    // Chapter list click delegation (jump, inline tag, edit, delete)
    els.chapterList.addEventListener('click', (e) => {
    const target = e.target as Element;
    const tagBtn = target.closest<HTMLElement>('[data-inline-tag]');
    if (tagBtn) {
        e.stopPropagation();
        toggleTagFilter(tagBtn.dataset.inlineTag ?? '');
        return;
    }
    const editBtn = target.closest<HTMLElement>('[data-edit-id]');
    if (editBtn) {
        e.stopPropagation();
        startEditingChapter(editBtn.dataset.editId ?? '');
        return;
    }
    const delBtn = target.closest<HTMLElement>('[data-delete-id]');
    if (delBtn) {
        e.stopPropagation();
        const id = delBtn.dataset.deleteId ?? '';
        state.chapters = state.chapters.filter((c) => c.id !== id);
        if (state.activeChapterId === id) state.activeChapterId = null;
        saveToStorage();
        renderAll();
        showToast('Chapter deleted');
        return;
    }
    const card = target.closest<HTMLElement>('[data-chapter-id]');
    if (card) {
        const chapterId = card.dataset.chapterId ?? '';
        jumpToChapter(chapterId, state.mode === 'review');
        if (state.mode === 'edit') startEditingChapter(chapterId);
    }
    });

    // Inline tag clicks inside active chapter spotlight
    els.activeChapterPanel.addEventListener('click', (e) => {
    const tagBtn = (e.target as Element).closest<HTMLElement>('[data-inline-tag]');
    if (tagBtn) toggleTagFilter(tagBtn.dataset.inlineTag ?? '');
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
    const comment = els.inputComment.value.trim();
    const editId = els.editChapterId.value;
    let updatedChapterId: string | null = null;

    if (editId) {
        if (!updateChapterComment(editId, comment, els.inputTags.value)) {
        showToast('The chapter no longer exists');
        return;
        }
        state.activeChapterId = editId;
        updatedChapterId = editId;
        showToast('Chapter comments saved');
    } else {
        const ts = parseTimestamp(els.inputTimestamp.value);
        const title = els.inputTitle.value.trim();
        if (!title) return;
        const newCh = {
        id: `ch-${Date.now()}`,
        timestamp: ts,
        title,
        comment,
        tags: extractTags(comment, els.inputTags.value),
        };
        state.chapters.push(newCh);
        state.activeChapterId = newCh.id;
        showToast('Chapter added');
    }
    if (!updatedChapterId) resetForm();
    saveToStorage();
    renderAll();
    if (updatedChapterId) startEditingChapter(updatedChapterId);
    });

    // Playback controls
    els.playbackSpeed.addEventListener('change', (e) => {
    els.videoPlayer.playbackRate = parseFloat((e.currentTarget as HTMLSelectElement).value) || 1;
    });
    els.btnPrevChapter.addEventListener('click', () => jumpRelativeChapter(-1));
    els.btnNextChapter.addEventListener('click', () => jumpRelativeChapter(1));

    // Track video playback to highlight active chapter
    els.videoPlayer.addEventListener('timeupdate', () => {
    const t = els.videoPlayer.currentTime || 0;

    if (state.chapters.length === 0) {
        els.currentTimeBadge.textContent = 'No chapter';
        return;
    }
    let current = null;
    for (let i = 0; i < state.chapters.length; i++) {
        if (t >= state.chapters[i].timestamp) {
        current = state.chapters[i];
        } else {
        break;
        }
    }
    els.currentTimeBadge.textContent = current
        ? `Chapter ${state.chapters.findIndex((chapter) => chapter.id === current?.id) + 1}`
        : 'Before chapters';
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
    const tag = ((e.target as HTMLElement | null)?.tagName || '').toLowerCase();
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
    loadFromStorage();
    if (state.chapters.length > 0) {
      state.activeChapterId = state.chapters[0].id;
    }
    renderAll();
  }
}

ChapterVault.initializeApp();
