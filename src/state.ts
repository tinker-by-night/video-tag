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
    mode: 'review' | 'edit';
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
    videoDropZone: getElement('videoDropZone'),
    loadedVideoName: getElement('loadedVideoName'),
    videoFileInput: getElement<HTMLInputElement>('videoFileInput'),
    dataFileInput: getElement<HTMLInputElement>('dataFileInput'),
    sidecarFileInput: getElement<HTMLInputElement>('sidecarFileInput'),
    videoHeaderActions: getElement('videoHeaderActions'),
    authorFormContainer: getElement('authorFormContainer'),
    chapterForm: getElement<HTMLFormElement>('chapterForm'),
    formHeading: getElement('formHeading'),
    chapterMetadataFields: getElement('chapterMetadataFields'),
    editChapterId: getElement<HTMLInputElement>('editChapterId'),
    inputTimestamp: getElement<HTMLInputElement>('inputTimestamp'),
    inputTitle: getElement<HTMLInputElement>('inputTitle'),
    inputComment: getElement<HTMLTextAreaElement>('inputComment'),
    tagSuggestions: getElement('tagSuggestions'),
    btnSaveChapter: getElement<HTMLButtonElement>('btnSaveChapter'),
    btnCancelEdit: getElement<HTMLButtonElement>('btnCancelEdit'),
    btnUseCurrentTime: getElement<HTMLButtonElement>('btnUseCurrentTime'),
    btnAddAtCurrentTime: getElement<HTMLButtonElement>('btnAddAtCurrentTime'),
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
    btnToggleMode: getElement<HTMLButtonElement>('btnToggleMode'),
    btnCloseVideoModal: getElement<HTMLButtonElement>('btnCloseVideoModal'),
    videoModal: getElement('videoModal'),
    btnModalPickFile: getElement<HTMLButtonElement>('btnModalPickFile'),
    btnPickLocalVideo: getElement<HTMLButtonElement>('btnPickLocalVideo'),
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
