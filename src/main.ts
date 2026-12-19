namespace ChapterVault {
  export function initializeApp(): void {
    // EVENT LISTENERS
    els.btnOpenVideoModal.addEventListener('click', () => els.videoModal.classList.remove('hidden'));
    els.btnLandingOpenUrl.addEventListener('click', () => els.videoModal.classList.remove('hidden'));
    els.authorModeRadio.addEventListener('change', () => {
    if (els.authorModeRadio.checked) setMode('author');
    });
    els.reviewModeRadio.addEventListener('change', () => {
    if (els.reviewModeRadio.checked) setMode('review');
    });
    els.btnSaveComment.addEventListener('click', () => {
    if (!saveActiveChapterComment(els.authorCommentInput.value)) {
        showToast('Select a chapter before saving a comment');
        return;
    }
    showToast('Chapter comment saved');
    });
    els.btnCloseVideoModal.addEventListener('click', () => els.videoModal.classList.add('hidden'));
    els.videoModal.addEventListener('click', (e) => {
    if (e.target === els.videoModal) els.videoModal.classList.add('hidden');
    });

    els.btnPickLocalVideo.addEventListener('click', () => els.videoFileInput.click());
    els.btnOpenExistingJson.addEventListener('click', () => els.projectFileInput.click());
    els.btnModalPickFile.addEventListener('click', () => els.videoFileInput.click());
    els.videoFileInput.addEventListener('change', (e) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) loadVideoForProject(file);
    });
    els.videoFileInput.addEventListener('cancel', cancelProjectVideoSelection);
    els.projectFileInput.addEventListener('change', (e) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) openProjectFromJson(file);
    input.value = '';
    });
    els.btnLoadUrl.addEventListener('click', () => loadDirectVideoUrl(els.directVideoUrl.value));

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
    els.sidecarFileInput.addEventListener('change', (e) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    const expectedFilename = input.dataset.expectedName;
    delete input.dataset.expectedName;
    if (file) handleImportFile(file, expectedFilename);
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

    // Chapter list click delegation (jump and inline tag)
    els.chapterList.addEventListener('click', (e) => {
    const target = e.target as Element;
    const tagBtn = target.closest<HTMLElement>('[data-inline-tag]');
    if (tagBtn) {
        e.stopPropagation();
        toggleTagFilter(tagBtn.dataset.inlineTag ?? '');
        return;
    }
    const card = target.closest<HTMLElement>('[data-chapter-id]');
    if (card) {
        const chapterId = card.dataset.chapterId ?? '';
        jumpToChapter(chapterId, true);
    }
    });

    // Inline tag clicks inside active chapter spotlight
    els.activeChapterPanel.addEventListener('click', (e) => {
    const tagBtn = (e.target as Element).closest<HTMLElement>('[data-inline-tag]');
    if (tagBtn) toggleTagFilter(tagBtn.dataset.inlineTag ?? '');
    });

    // Playback controls
    els.playbackSpeed.addEventListener('change', (e) => {
    els.videoPlayer.playbackRate = parseFloat((e.currentTarget as HTMLSelectElement).value) || 1;
    });
    els.btnPrevChapter.addEventListener('click', () => jumpRelativeChapter(-1));
    els.btnNextChapter.addEventListener('click', () => jumpRelativeChapter(1));

    // Track video playback to highlight and display the active chapter
    els.videoPlayer.addEventListener('timeupdate', handlePlaybackTimeUpdate);
    els.videoPlayer.addEventListener('ended', handlePlaybackEnded);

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
    renderAll();
  }
}

ChapterVault.initializeApp();
