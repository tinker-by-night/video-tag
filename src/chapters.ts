namespace Loci {
  let playThroughSettingBeforeUnsavedComment: boolean | null = null;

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

  export function sortChapters(): void {
    state.chapters.sort((a, b) => a.timestamp - b.timestamp);
  }

  export function isEditableKeyboardTarget(
    target: EventTarget | null,
  ): boolean {
    if (!target || !('tagName' in target)) return false;
    const element = target as HTMLElement;
    const tag = element.tagName.toLowerCase();
    return (
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      element.isContentEditable
    );
  }

  export function setPlaybackSpeed(value: string): void {
    els.videoPlayer.playbackRate = parseFloat(value) || 1;
  }

  export function handleKeyboardShortcut(e: KeyboardEvent): void {
    if (isEditableKeyboardTarget(e.target)) return;

    if (e.code === 'Space' && !els.videoPlayer.classList.contains('hidden')) {
      e.preventDefault();
      if (els.videoPlayer.paused) els.videoPlayer.play().catch(() => {});
      else els.videoPlayer.pause();
    } else if (
      e.code === 'ArrowLeft' &&
      !els.videoPlayer.classList.contains('hidden')
    ) {
      e.preventDefault();
      els.videoPlayer.currentTime = Math.max(
        0,
        els.videoPlayer.currentTime - 5,
      );
    } else if (
      e.code === 'ArrowRight' &&
      !els.videoPlayer.classList.contains('hidden')
    ) {
      e.preventDefault();
      els.videoPlayer.currentTime = Math.min(
        els.videoPlayer.duration || Infinity,
        els.videoPlayer.currentTime + 5,
      );
    } else if (e.key === '[' || e.key.toLowerCase() === 'p') {
      e.preventDefault();
      jumpRelativeChapter(-1);
    } else if (e.key === ']' || e.key.toLowerCase() === 'n') {
      e.preventDefault();
      jumpRelativeChapter(1);
    }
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
          const chTags = new Set(ch.tags || []);
          if (state.matchMode === 'ALL') {
            if (!activeTags.every((t) => chTags.has(t))) return false;
          } else {
            if (!activeTags.some((t) => chTags.has(t))) return false;
          }
        }
        // Search filter
        if (q) {
          const hay =
            `${ch.index} ${ch.title} ${ch.comment} ${(ch.tags || []).join(' ')}`.toLowerCase();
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

    const sortedTags = Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );

    if (sortedTags.length === 0) {
      els.tagFilterBar.innerHTML =
        '<span class="text-[11px] text-slate-500 italic">No tags yet. Add #thing-event, @person, or /action in chapter comments.</span>';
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

    const hasFilters =
      state.selectedTags.size > 0 || state.searchQuery.trim().length > 0;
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
                Load a video with chapter markers or import its matching JSON chapter sidecar.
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

    els.chapterList.innerHTML = filtered
      .map((ch) => {
        const isActive = ch.id === state.activeChapterId;
        return `
            <article data-chapter-id="${ch.id}" class="chapter-card cursor-pointer rounded-xl p-3 border border-studio-800 bg-studio-900/90 hover:border-studio-600 transition-all ${isActive ? 'chapter-active' : ''}">
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                <span class="text-[10px] font-mono text-indigo-300 shrink-0">#${ch.index}</span>
                <h4 class="text-xs font-semibold text-slate-100 truncate">${escapeHtml(ch.title)}</h4>
                <span class="text-[10px] font-mono text-slate-500 shrink-0">${formatTime(ch.timestamp)}</span>
                </div>
            </div>
            ${ch.comment ? `<p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed">${renderCommentWithClickableTags(ch.comment)}</p>` : ''}
            </article>
        `;
      })
      .join('');
  }

  export function updateChapterCommentEditor(chapter: Chapter | null): void {
    els.authorCommentEditor.classList.toggle('hidden', chapter === null);
    els.authorCommentEditor.classList.toggle(
      'mobile-edit-open',
      state.isEditingComment,
    );
    els.btnEditComment.classList.toggle(
      'hidden',
      chapter === null || state.isEditingComment,
    );
    if (!chapter) {
      state.isEditingComment = false;
      els.authorCommentInput.value = '';
      updatePlayThroughForUnsavedComment();
      return;
    }
    els.authorCommentInput.value = chapter.comment || '';
    els.authorCommentInput.innerHTML = renderEditableComment(
      chapter.comment || '',
    );
    updatePlayThroughForUnsavedComment();
  }

  export function updatePlayThroughForUnsavedComment(): void {
    const activeChapter = state.chapters.find(
      (chapter) => chapter.id === state.activeChapterId,
    );
    const hasUnsavedComment =
      activeChapter !== undefined &&
      els.authorCommentInput.value !== activeChapter.comment;

    if (hasUnsavedComment) {
      if (playThroughSettingBeforeUnsavedComment === null) {
        playThroughSettingBeforeUnsavedComment =
          els.playThroughChaptersToggle.checked;
      }
      els.playThroughChaptersToggle.checked = false;
      els.playThroughChaptersToggle.disabled = true;
      return;
    }

    if (playThroughSettingBeforeUnsavedComment !== null) {
      els.playThroughChaptersToggle.checked =
        playThroughSettingBeforeUnsavedComment;
      playThroughSettingBeforeUnsavedComment = null;
    }
    els.playThroughChaptersToggle.disabled = false;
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

    const hasFilters =
      state.selectedTags.size > 0 || state.searchQuery.trim().length > 0;
    if (els.playThroughChaptersToggle.checked && hasFilters && current) {
      const currentChapterId = current.id;
      const filtered = getFilteredChapters();
      if (!filtered.some((chapter) => chapter.id === currentChapterId)) {
        const nextChapter = filtered.find(
          (chapter) => chapter.timestamp > time,
        );
        if (nextChapter) {
          els.videoPlayer.currentTime = nextChapter.timestamp;
        } else {
          els.videoPlayer.pause();
        }
        return;
      }
    }

    if (
      current &&
      current.id !== state.activeChapterId &&
      !els.playThroughChaptersToggle.checked
    ) {
      const activeChapter = state.chapters.find(
        (chapter) => chapter.id === state.activeChapterId,
      );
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
      state.isEditingComment = false;
      renderChapters();
      updateChapterCommentEditor(current);

      const cardEl = els.chapterList.querySelector(
        `[data-chapter-id="${current.id}"]`,
      );
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  export function handlePlaybackEnded(): void {
    if (els.playThroughChaptersToggle.checked) return;

    const activeChapter = state.chapters.find(
      (chapter) => chapter.id === state.activeChapterId,
    );
    if (!activeChapter) return;

    els.videoPlayer.currentTime = activeChapter.timestamp;
    els.videoPlayer.play().catch(() => {});
  }

  export function renderAll(): void {
    sortChapters();
    renderTagFilterBar();
    renderChapters();
    const active = state.chapters.find((c) => c.id === state.activeChapterId);
    updateChapterCommentEditor(active ?? null);
    els.currentTimeBadge.textContent = active
      ? `Chapter ${state.chapters.findIndex((c) => c.id === active.id) + 1}`
      : 'No chapter';
    els.chapterWarning.classList.toggle(
      'hidden',
      !state.currentVideoUrl || state.chapters.length > 0,
    );
  }

  export function saveActiveChapterComment(comment: string): boolean {
    const chapter = state.chapters.find(
      (item) => item.id === state.activeChapterId,
    );
    if (!chapter) return false;
    chapter.comment = comment.trim();
    chapter.tags = extractTags(chapter.comment, '');
    state.isEditingComment = false;
    renderAll();
    return true;
  }

  export function cancelCommentEdit(): void {
    state.isEditingComment = false;
    renderAll();
  }

  // Actions
  export function toggleTagFilter(tag: string): void {
    const clean = normalizeTag(tag);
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
    if (chapterId !== state.activeChapterId && state.isEditingComment) {
      const activeChapter = state.chapters.find(
        (chapter) => chapter.id === state.activeChapterId,
      );
      if (
        activeChapter &&
        els.authorCommentInput.value !== activeChapter.comment
      ) {
        showToast('Save or cancel the comment edit before changing chapters');
        return;
      }
      state.isEditingComment = false;
    }
    state.activeChapterId = ch.id;
    els.currentTimeBadge.textContent = `Chapter ${state.chapters.findIndex((chapter) => chapter.id === ch.id) + 1}`;
    if (!els.videoPlayer.classList.contains('hidden')) {
      els.videoPlayer.currentTime = ch.timestamp;
      if (autoPlay) els.videoPlayer.play().catch(() => {});
    }
    renderChapters();
    updateChapterCommentEditor(ch);
  }

  export function jumpRelativeChapter(delta: number): void {
    const list = getFilteredChapters();
    if (list.length === 0) return;
    const idx = list.findIndex((c) => c.id === state.activeChapterId);
    let targetIdx = idx === -1 ? 0 : idx + delta;
    targetIdx = Math.max(0, Math.min(list.length - 1, targetIdx));
    jumpToChapter(list[targetIdx].id, true);
  }
}
