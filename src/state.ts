namespace ChapterVault {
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
    mode: 'author' | 'review';
    searchQuery: string;
    activeChapterId: string | null;
    currentVideoUrl: string | null;
    currentVideoName: string | null;
  }

  export const state: AppState = {
    chapters: [],
    selectedTags: new Set<string>(),
    matchMode: 'ANY',
    mode: 'review',
    searchQuery: '',
    activeChapterId: null,
    currentVideoUrl: null,
    currentVideoName: null,
  };

  function getElement<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) {
      throw new Error(`Required app element #${id} was not found`);
    }
    return element as T;
  }

  export const els = {
    videoPlayer: getElement<HTMLVideoElement>('videoPlayer'),
    videoEmptyState: getElement('videoEmptyState'),
    chapterWarning: getElement('chapterWarning'),
    videoDropZone: getElement('videoDropZone'),
    loadedVideoName: getElement('loadedVideoName'),
    videoFileInput: getElement<HTMLInputElement>('videoFileInput'),
    dataFileInput: getElement<HTMLInputElement>('dataFileInput'),
    sidecarFileInput: getElement<HTMLInputElement>('sidecarFileInput'),
    projectFileInput: getElement<HTMLInputElement>('projectFileInput'),
    videoHeaderActions: getElement('videoHeaderActions'),
    authorModeRadio: getElement<HTMLInputElement>('authorModeRadio'),
    reviewModeRadio: getElement<HTMLInputElement>('reviewModeRadio'),
    chapterList: getElement('chapterList'),
    chapterCountBadge: getElement('chapterCountBadge'),
    tagFilterBar: getElement('tagFilterBar'),
    searchInput: getElement<HTMLInputElement>('searchInput'),
    btnClearFilters: getElement<HTMLButtonElement>('btnClearFilters'),
    btnToggleMatchAll: getElement<HTMLButtonElement>('btnToggleMatchAll'),
    matchModeLabel: getElement('matchModeLabel'),
    activeChapterNum: getElement('activeChapterNum'),
    activeChapterTime: getElement('activeChapterTime'),
    activeChapterTitle: getElement('activeChapterTitle'),
    activeChapterComment: getElement('activeChapterComment'),
    authorCommentEditor: getElement('authorCommentEditor'),
    authorCommentInput: getElement<HTMLTextAreaElement>('authorCommentInput'),
    tagSuggestions: getElement('tagSuggestions'),
    btnSaveComment: getElement<HTMLButtonElement>('btnSaveComment'),
    activeChapterPanel: getElement('activeChapterPanel'),
    videoUtilityBar: getElement('videoUtilityBar'),
    chapterSidebar: getElement('chapterSidebar'),
    currentTimeBadge: getElement('currentTimeBadge'),
    playbackSpeed: getElement<HTMLSelectElement>('playbackSpeed'),
    playThroughChaptersToggle: getElement<HTMLInputElement>('playThroughChaptersToggle'),
    btnPrevChapter: getElement<HTMLButtonElement>('btnPrevChapter'),
    btnNextChapter: getElement<HTMLButtonElement>('btnNextChapter'),
    btnOpenVideoModal: getElement<HTMLButtonElement>('btnOpenVideoModal'),
    btnLandingOpenUrl: getElement<HTMLButtonElement>('btnLandingOpenUrl'),
    btnCloseVideoModal: getElement<HTMLButtonElement>('btnCloseVideoModal'),
    videoModal: getElement('videoModal'),
    btnModalPickFile: getElement<HTMLButtonElement>('btnModalPickFile'),
    btnPickLocalVideo: getElement<HTMLButtonElement>('btnPickLocalVideo'),
    btnOpenExistingJson: getElement<HTMLButtonElement>('btnOpenExistingJson'),
    directVideoUrl: getElement<HTMLInputElement>('directVideoUrl'),
    btnLoadUrl: getElement<HTMLButtonElement>('btnLoadUrl'),
    btnExportJson: getElement<HTMLButtonElement>('btnExportJson'),
    btnImportData: getElement<HTMLButtonElement>('btnImportData'),
    btnShortcuts: getElement<HTMLButtonElement>('btnShortcuts'),
    btnCloseShortcuts: getElement<HTMLButtonElement>('btnCloseShortcuts'),
    shortcutsModal: getElement('shortcutsModal'),
    toast: getElement('toast'),
    toastMessage: getElement('toastMessage'),
  };
}
