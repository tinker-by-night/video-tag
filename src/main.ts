/// <reference path="./state.ts" />
/// <reference path="./tags.ts" />
/// <reference path="./chapters.ts" />
/// <reference path="./mp4-chapters.ts" />
/// <reference path="./projects.ts" />
/// <reference path="./media.ts" />

namespace Loci {
  let tagSuggestionRange: { start: number; end: number } | null = null;
  let activeTagSuggestionIndex = 0;

  function getCommentEditorCaret(): number {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0)
      return els.authorCommentInput.textContent?.length ?? 0;
    const range = selection.getRangeAt(0);
    if (!els.authorCommentInput.contains(range.startContainer))
      return els.authorCommentInput.textContent?.length ?? 0;
    const beforeCaret = range.cloneRange();
    beforeCaret.selectNodeContents(els.authorCommentInput);
    beforeCaret.setEnd(range.startContainer, range.startOffset);
    return beforeCaret.toString().length;
  }

  function setCommentEditorCaret(offset: number): void {
    const selection = window.getSelection();
    if (!selection) return;
    const walker = document.createTreeWalker(
      els.authorCommentInput,
      NodeFilter.SHOW_TEXT,
    );
    let remaining = offset;
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        const range = document.createRange();
        range.setStart(node, remaining);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        return;
      }
      remaining -= length;
    }
  }

  function renderCommentEditor(): void {
    const caret = getCommentEditorCaret();
    els.authorCommentInput.innerHTML = renderEditableComment(
      els.authorCommentInput.textContent || '',
    );
    setCommentEditorCaret(caret);
  }

  function hideTagSuggestions(): void {
    tagSuggestionRange = null;
    els.tagSuggestions.classList.add('hidden');
    els.authorCommentInput.setAttribute('aria-expanded', 'false');
  }

  function updateTagSuggestions(): void {
    const suggestions = getTagSuggestions(
      els.authorCommentInput.value,
      els.authorCommentInput.selectionStart,
      state.chapters.flatMap((chapter) => chapter.tags || []),
    );
    if (!suggestions) {
      hideTagSuggestions();
      return;
    }

    tagSuggestionRange = { start: suggestions.start, end: suggestions.end };
    activeTagSuggestionIndex = 0;
    els.tagSuggestions.innerHTML = suggestions.suggestions
      .map((tag, index) => {
        const selected = index === 0;
        const classes = getTagBadgeClasses(tag);
        return `<button type="button" role="option" aria-selected="${selected}" data-tag-suggestion="${escapeHtml(tag)}" data-tag-suggestion-index="${index}" class="w-full flex items-center rounded-md px-2 py-1 text-left text-xs ${selected ? 'bg-studio-800' : 'hover:bg-studio-800'}">
          <span class="inline-flex items-center rounded-full border px-1.5 py-0.5 ${classes}">${escapeHtml(tag)}</span>
        </button>`;
      })
      .join('');
    els.tagSuggestions.classList.remove('hidden');
    els.authorCommentInput.setAttribute('aria-expanded', 'true');
  }

  function setActiveTagSuggestion(index: number): void {
    const options = els.tagSuggestions.querySelectorAll<HTMLButtonElement>(
      '[data-tag-suggestion-index]',
    );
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
    const value = els.authorCommentInput.textContent || '';
    els.authorCommentInput.textContent = replaceTagSuggestion(
      value,
      start,
      end,
      tag,
    );
    renderCommentEditor();
    els.authorCommentInput.focus();
    setCommentEditorCaret(start + tag.length);
    updateTagSuggestions();
  }

  function initializeCommentEditor(): void {
    els.authorCommentInput.addEventListener('input', () => {
      renderCommentEditor();
      updateTagSuggestions();
      updatePlayThroughForUnsavedComment();
    });
    els.authorCommentInput.addEventListener('blur', hideTagSuggestions);
    els.authorCommentInput.addEventListener('keydown', (e) => {
      const options = els.tagSuggestions.querySelectorAll<HTMLButtonElement>(
        '[data-tag-suggestion-index]',
      );
      if (options.length === 0) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveTagSuggestion(
          activeTagSuggestionIndex + (e.key === 'ArrowDown' ? 1 : -1),
        );
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectTagSuggestion(
          options[activeTagSuggestionIndex].dataset.tagSuggestion ?? '',
        );
      } else if (e.key === 'Escape') {
        hideTagSuggestions();
      }
    });
    els.tagSuggestions.addEventListener('mousedown', (e) => e.preventDefault());
    els.tagSuggestions.addEventListener('click', (e) => {
      const option = (e.target as Element).closest<HTMLButtonElement>(
        '[data-tag-suggestion]',
      );
      if (option) selectTagSuggestion(option.dataset.tagSuggestion ?? '');
    });
  }

  function initializeCommentSaving(): void {
    els.btnEditComment.addEventListener('click', () => {
      state.isEditingComment = true;
      renderAll();
      els.authorCommentInput.focus();
    });
    els.btnCancelCommentEdit.addEventListener('click', () => {
      cancelCommentEdit();
    });
    els.btnSaveComment.addEventListener('click', () => {
      if (!saveActiveChapterComment(els.authorCommentInput.value)) {
        showToast('Select a chapter before saving a comment');
        return;
      }
      void persistCommittedComments().then(
        ({ recovered, exported, errors }) => {
          if (errors.length > 0) {
            showToast(
              `Comment saved${recovered ? ' for browser recovery' : ''}; ${errors.join('; ')}`,
            );
          } else if (exported) {
            showToast('Comment saved and exported to JSON');
          } else if (recovered) {
            showToast(
              'Comment saved in this browser; export JSON for a portable copy',
            );
          } else {
            showToast('Comment saved, but browser recovery is unavailable');
          }
        },
        (error: unknown) => {
          showToast(
            `Comment saved, but persistence failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        },
      );
    });
  }

  function initializeVideoModal(): void {
    els.btnOpenVideoModal.addEventListener('click', () =>
      els.videoModal.classList.remove('hidden'),
    );
    els.btnCloseVideoModal.addEventListener('click', () =>
      els.videoModal.classList.add('hidden'),
    );
    els.videoModal.addEventListener('click', (e) => {
      if (e.target === els.videoModal) els.videoModal.classList.add('hidden');
    });
  }

  function initializeVideoSelection(): void {
    const openVideoPicker = (): void => {
      void chooseVideoFile(els.videoFileInput).catch((error: unknown) => {
        showToast(
          `Could not open video: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    };
    els.btnPickLocalVideo.addEventListener('click', openVideoPicker);
    els.btnModalPickFile.addEventListener('click', openVideoPicker);
    els.videoFileInput.addEventListener('change', (e) => {
      const input = e.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (!file) {
        cancelRecentProjectVideoSelection();
        return;
      }
      void openRecentProjectFromFile(file)
        .then((openedRecentProject) => {
          if (openedRecentProject) return;
          loadLocalVideoFile(file);
          if (!state.currentVideoHandle) {
            void rememberFileProject(file).catch((error: unknown) => {
              showToast(
                `Could not save recent project: ${error instanceof Error ? error.message : String(error)}`,
              );
            });
          }
        })
        .catch((error: unknown) => {
          showToast(
            `Could not open video: ${error instanceof Error ? error.message : String(error)}`,
          );
        });
    });
    els.videoFileInput.addEventListener(
      'cancel',
      cancelRecentProjectVideoSelection,
    );
    initializeVideoDrop();
  }

  function initializeRecentProjectList(): void {
    els.recentProjectsList.addEventListener('click', (e) => {
      const target = e.target as Element;
      const deleteButton = target.closest<HTMLButtonElement>(
        '[data-delete-project-id]',
      );
      if (deleteButton) {
        e.stopPropagation();
        void deleteRecentProject(
          deleteButton.dataset.deleteProjectId ?? '',
        ).catch((error: unknown) => {
          showToast(
            `Could not delete recent project: ${error instanceof Error ? error.message : String(error)}`,
          );
        });
        return;
      }
      const button = target.closest<HTMLButtonElement>('[data-project-id]');
      if (!button) return;
      if (button.dataset.requiresVideo === 'true') {
        requestRecentProjectVideo(button.dataset.projectId ?? '');
        return;
      }
      void openRecentProject(button.dataset.projectId ?? '').catch(
        (error: unknown) => {
          showToast(
            `Could not reopen project: ${error instanceof Error ? error.message : String(error)}`,
          );
        },
      );
    });
  }

  function initializeVideoDrop(): void {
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
      handleVideoDrop(e.dataTransfer?.files?.[0]);
    });
  }

  function initializeDataImportExport(): void {
    els.btnExportJson.addEventListener('click', exportJson);
    els.btnImportData.addEventListener('click', () => {
      void chooseImportFile(els.dataFileInput).catch((error: unknown) => {
        showToast(
          `Could not import chapter JSON: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    });
    els.dataFileInput.addEventListener('change', (e) => {
      const input = e.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      if (file) {
        state.currentSidecarHandle = null;
        void handleImportFile(file).then((imported) => {
          if (imported && state.currentVideoFile && !state.currentVideoHandle) {
            return rememberFileProject(state.currentVideoFile, file).catch(
              (error: unknown) => {
                showToast(
                  `Could not save recent project: ${error instanceof Error ? error.message : String(error)}`,
                );
              },
            );
          }
        });
      }
      input.value = '';
    });
  }

  function initializeShortcutsModal(): void {
    els.btnShortcuts.addEventListener('click', () =>
      els.shortcutsModal.classList.remove('hidden'),
    );
    els.btnCloseShortcuts.addEventListener('click', () =>
      els.shortcutsModal.classList.add('hidden'),
    );
    els.shortcutsModal.addEventListener('click', (e) => {
      if (e.target === els.shortcutsModal)
        els.shortcutsModal.classList.add('hidden');
    });
  }

  function initializeSearchAndFilters(): void {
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
      const btn = (e.target as Element).closest<HTMLElement>(
        '[data-filter-tag]',
      );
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
  }

  function initializePlaybackControls(): void {
    els.playbackSpeed.addEventListener('change', (e) => {
      setPlaybackSpeed((e.currentTarget as HTMLSelectElement).value);
    });
    els.btnPrevChapter.addEventListener('click', () => jumpRelativeChapter(-1));
    els.btnNextChapter.addEventListener('click', () => jumpRelativeChapter(1));
    els.btnFullscreen.addEventListener('click', () => {
      void enterVideoFullscreen().catch((error: unknown) => {
        showToast(
          `Could not enter fullscreen: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    });

    // Track video playback to highlight and display the active chapter
    els.videoPlayer.addEventListener('timeupdate', handlePlaybackTimeUpdate);
    els.videoPlayer.addEventListener('ended', handlePlaybackEnded);
  }

  export function initializeApp(): void {
    initializeCommentEditor();
    initializeCommentSaving();
    initializeVideoModal();
    initializeVideoSelection();
    initializeRecentProjectList();
    initializeDataImportExport();
    initializeShortcutsModal();
    initializeSearchAndFilters();
    initializePlaybackControls();
    document.addEventListener('keydown', handleKeyboardShortcut);
    renderAll();
    void renderRecentProjects().catch((error: unknown) => {
      showToast(
        `Could not load recent projects: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }
}

Loci.initializeApp();
