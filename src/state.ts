namespace Loci {
  export interface Chapter {
    id: string;
    timestamp: number;
    title: string;
    comment: string;
    tags: string[];
  }

  interface AppState {
    chapters: Chapter[];
    selectedTags: Set<string>;
    matchMode: 'ANY' | 'ALL';
    searchQuery: string;
    activeChapterId: string | null;
    isEditingComment: boolean;
    currentVideoUrl: string | null;
    currentVideoName: string | null;
    currentVideoFile: File | null;
    currentVideoHandle: PersistentFileHandle | null;
    currentSidecarHandle: PersistentFileHandle | null;
    currentVideoStorageKey: string | null;
    recoveredChapters: Chapter[] | null;
  }

  export const state: AppState = {
    chapters: [],
    selectedTags: new Set<string>(),
    matchMode: 'ANY',
    searchQuery: '',
    activeChapterId: null,
    isEditingComment: false,
    currentVideoUrl: null,
    currentVideoName: null,
    currentVideoFile: null,
    currentVideoHandle: null,
    currentSidecarHandle: null,
    currentVideoStorageKey: null,
    recoveredChapters: null,
  };

  function getElement<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) {
      throw new Error(`Required app element #${id} was not found`);
    }
    return element as T;
  }

  interface CommentEditorElement extends HTMLElement {
    value: string;
    selectionStart: number;
  }

  const authorCommentInput =
    getElement<CommentEditorElement>('authorCommentInput');
  Object.defineProperties(authorCommentInput, {
    value: {
      get(): string {
        return authorCommentInput.textContent || '';
      },
      set(value: string): void {
        authorCommentInput.textContent = value;
      },
    },
    selectionStart: {
      get(): number {
        const selection = document.getSelection();
        if (!selection || selection.rangeCount === 0)
          return authorCommentInput.textContent?.length || 0;
        const range = selection.getRangeAt(0);
        if (!authorCommentInput.contains(range.startContainer))
          return authorCommentInput.textContent?.length || 0;
        const beforeCaret = range.cloneRange();
        beforeCaret.selectNodeContents(authorCommentInput);
        beforeCaret.setEnd(range.startContainer, range.startOffset);
        return beforeCaret.toString().length;
      },
    },
  });

  export const els = {
    videoPlayer: getElement<HTMLVideoElement>('videoPlayer'),
    videoEmptyState: getElement('videoEmptyState'),
    chapterWarning: getElement('chapterWarning'),
    videoDropZone: getElement('videoDropZone'),
    btnFullscreen: getElement<HTMLButtonElement>('btnFullscreen'),
    loadedVideoName: getElement('loadedVideoName'),
    videoFileInput: getElement<HTMLInputElement>('videoFileInput'),
    dataFileInput: getElement<HTMLInputElement>('dataFileInput'),
    recentProjectsList: getElement('recentProjectsList'),
    videoHeaderActions: getElement('videoHeaderActions'),
    chapterList: getElement('chapterList'),
    chapterCountBadge: getElement('chapterCountBadge'),
    tagFilterBar: getElement('tagFilterBar'),
    searchInput: getElement<HTMLInputElement>('searchInput'),
    btnClearFilters: getElement<HTMLButtonElement>('btnClearFilters'),
    btnToggleMatchAll: getElement<HTMLButtonElement>('btnToggleMatchAll'),
    matchModeLabel: getElement('matchModeLabel'),
    authorCommentEditor: getElement('authorCommentEditor'),
    authorCommentInput,
    tagSuggestions: getElement('tagSuggestions'),
    btnEditComment: getElement<HTMLButtonElement>('btnEditComment'),
    btnCancelCommentEdit: getElement<HTMLButtonElement>('btnCancelCommentEdit'),
    btnSaveComment: getElement<HTMLButtonElement>('btnSaveComment'),
    videoUtilityBar: getElement('videoUtilityBar'),
    chapterSidebar: getElement('chapterSidebar'),
    currentTimeBadge: getElement('currentTimeBadge'),
    playbackSpeed: getElement<HTMLSelectElement>('playbackSpeed'),
    playThroughChaptersToggle: getElement<HTMLInputElement>(
      'playThroughChaptersToggle',
    ),
    btnPrevChapter: getElement<HTMLButtonElement>('btnPrevChapter'),
    btnNextChapter: getElement<HTMLButtonElement>('btnNextChapter'),
    btnOpenVideoModal: getElement<HTMLButtonElement>('btnOpenVideoModal'),
    btnCloseVideoModal: getElement<HTMLButtonElement>('btnCloseVideoModal'),
    videoModal: getElement('videoModal'),
    btnModalPickFile: getElement<HTMLButtonElement>('btnModalPickFile'),
    btnPickLocalVideo: getElement<HTMLButtonElement>('btnPickLocalVideo'),
    btnExportJson: getElement<HTMLButtonElement>('btnExportJson'),
    btnImportData: getElement<HTMLButtonElement>('btnImportData'),
    btnShortcuts: getElement<HTMLButtonElement>('btnShortcuts'),
    btnCloseShortcuts: getElement<HTMLButtonElement>('btnCloseShortcuts'),
    shortcutsModal: getElement('shortcutsModal'),
    toast: getElement('toast'),
    toastMessage: getElement('toastMessage'),
  };
}
