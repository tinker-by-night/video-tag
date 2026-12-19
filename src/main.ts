namespace ChapterVault {
  let tagSuggestionRange: { start: number; end: number } | null = null;
  let activeTagSuggestionIndex = 0;

  function updateTagSuggestions(): void {
    const comment = els.inputComment.value;
    const suggestions = getTagSuggestions(
      comment,
      els.inputComment.selectionStart,
      state.chapters.flatMap((chapter) => chapter.tags || []),
    );
    if (!suggestions) {
      tagSuggestionRange = null;
      hideTagSuggestions();
      return;
    }

    tagSuggestionRange = { start: suggestions.start, end: suggestions.end };
    activeTagSuggestionIndex = 0;
    els.tagSuggestions.innerHTML = suggestions.suggestions
      .map((tag, index) => {
        const selected = index === activeTagSuggestionIndex;
        const classes = getTagBadgeClasses(tag);
        return `<button type="button" role="option" aria-selected="${selected}" data-tag-suggestion="${escapeHtml(tag)}" data-tag-suggestion-index="${index}" class="w-full flex items-center rounded-md px-2 py-1 text-left text-xs ${selected ? 'bg-studio-800' : 'hover:bg-studio-800'}">
          <span class="inline-flex items-center rounded-full border px-1.5 py-0.5 ${classes}">${escapeHtml(tag)}</span>
        </button>`;
      })
      .join('');
    els.tagSuggestions.classList.remove('hidden');
    els.inputComment.setAttribute('aria-expanded', 'true');
  }

  function setActiveTagSuggestion(index: number): void {
    const options = els.tagSuggestions.querySelectorAll<HTMLButtonElement>('[data-tag-suggestion-index]');
    if (options.length === 0) return;
    activeTagSuggestionIndex = (index + options.length) % options.length;
    options.forEach((option, optionIndex) => {
      const selected = optionIndex === activeTagSuggestionIndex;
      option.setAttribute('aria-selected', String(selected));
      option.classList.toggle('bg-studio-800', selected);
    });
  }

  function selectTagSuggestion(tag: string): void {
    if (!tagSuggestionRange) return;
    const { start, end } = tagSuggestionRange;
    els.inputComment.setRangeText(tag, start, end, 'end');
    els.inputComment.focus();
    tagSuggestionRange = null;
    updateTagSuggestions();
  }

  export function initializeApp(): void {
    // EVENT LISTENERS
    els.btnOpenVideoModal.addEventListener('click', () => els.videoModal.classList.remove('hidden'));
    els.btnLandingOpenUrl.addEventListener('click', () => els.videoModal.classList.remove('hidden'));
    els.btnToggleMode.addEventListener('click', () => {
    setMode(state.mode === 'review' ? 'edit' : 'review');
    });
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
        renderAll();
        showToast('Chapter deleted');
        return;
    }
    const card = target.closest<HTMLElement>('[data-chapter-id]');
    if (card) {
        const chapterId = card.dataset.chapterId ?? '';
        if (state.mode === 'edit') startEditingChapter(chapterId);
        else jumpToChapter(chapterId, true);
    }
    });

    // Inline tag clicks inside active chapter spotlight
    els.activeChapterPanel.addEventListener('click', (e) => {
    const tagBtn = (e.target as Element).closest<HTMLElement>('[data-inline-tag]');
    if (tagBtn) toggleTagFilter(tagBtn.dataset.inlineTag ?? '');
    });

    // Chapter Editor
    els.btnUseCurrentTime.addEventListener('click', () => {
    const t = els.videoPlayer.currentTime || 0;
    els.inputTimestamp.value = formatTime(t);
    });
    els.btnAddAtCurrentTime.addEventListener('click', () => {
    resetForm();
    els.authorFormContainer.classList.remove('hidden');
    els.inputTimestamp.value = formatTime(els.videoPlayer.currentTime || 0);
    els.inputTitle.focus();
    });
    els.btnCancelEdit.addEventListener('click', resetForm);

    els.inputComment.addEventListener('input', updateTagSuggestions);
    els.inputComment.addEventListener('blur', hideTagSuggestions);
    els.inputComment.addEventListener('keydown', (e) => {
      const options = els.tagSuggestions.querySelectorAll<HTMLButtonElement>('[data-tag-suggestion-index]');
      if (options.length === 0) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveTagSuggestion(activeTagSuggestionIndex + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectTagSuggestion(options[activeTagSuggestionIndex].dataset.tagSuggestion ?? '');
      } else if (e.key === 'Escape') {
        hideTagSuggestions();
      }
    });
    els.tagSuggestions.addEventListener('mousedown', (e) => e.preventDefault());
    els.tagSuggestions.addEventListener('click', (e) => {
      const option = (e.target as Element).closest<HTMLButtonElement>('[data-tag-suggestion]');
      if (option) selectTagSuggestion(option.dataset.tagSuggestion ?? '');
    });

    els.chapterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const comment = els.inputComment.value.trim();
    const editId = els.editChapterId.value;
    let updatedChapterId: string | null = null;

    if (editId) {
        if (!updateChapterComment(editId, comment)) {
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
        tags: extractTags(comment, ''),
        };
        state.chapters.push(newCh);
        state.activeChapterId = newCh.id;
        showToast('Chapter added');
    }
    if (!updatedChapterId) resetForm();
    renderAll();
    if (updatedChapterId) startEditingChapter(updatedChapterId);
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
    setMode('review');
    renderAll();
  }
}

ChapterVault.initializeApp();
