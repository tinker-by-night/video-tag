namespace ChapterVault {
  export interface Chapter {
    id: string;
    timestamp: number;
    title: string;
    comment: string;
    tags: string[];
  }

  export type AppMode = 'review' | 'edit';

  interface AppState {
    chapters: Chapter[];
    mode: AppMode;
    selectedTags: Set<string>;
    matchMode: 'ANY' | 'ALL';
    searchQuery: string;
    activeChapterId: string | null;
    currentVideoUrl: string | null;
  }

  export const STORAGE_KEY = 'chaptervault_studio_data_v1';

  export const state: AppState = {
    chapters: [],
    mode: 'review',
    selectedTags: new Set<string>(),
    matchMode: 'ANY',
    searchQuery: '',
    activeChapterId: null,
    currentVideoUrl: null,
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
    btnModeReview: getElement<HTMLButtonElement>('btnModeReview'),
    btnModeEdit: getElement<HTMLButtonElement>('btnModeEdit'),
    authorFormContainer: getElement('authorFormContainer'),
    chapterForm: getElement<HTMLFormElement>('chapterForm'),
    formHeading: getElement('formHeading'),
    chapterMetadataFields: getElement('chapterMetadataFields'),
    editChapterId: getElement<HTMLInputElement>('editChapterId'),
    inputTimestamp: getElement<HTMLInputElement>('inputTimestamp'),
    inputTitle: getElement<HTMLInputElement>('inputTitle'),
    inputComment: getElement<HTMLTextAreaElement>('inputComment'),
    inputTags: getElement<HTMLInputElement>('inputTags'),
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
    activeChapterTags: getElement('activeChapterTags'),
    activeChapterPanel: getElement('activeChapterPanel'),
    currentTimeBadge: getElement('currentTimeBadge'),
    playbackSpeed: getElement<HTMLSelectElement>('playbackSpeed'),
    playThroughChaptersToggle: getElement<HTMLInputElement>('playThroughChaptersToggle'),
    btnPrevChapter: getElement<HTMLButtonElement>('btnPrevChapter'),
    btnNextChapter: getElement<HTMLButtonElement>('btnNextChapter'),
    btnOpenVideoModal: getElement<HTMLButtonElement>('btnOpenVideoModal'),
    btnCloseVideoModal: getElement<HTMLButtonElement>('btnCloseVideoModal'),
    videoModal: getElement('videoModal'),
    btnModalPickFile: getElement<HTMLButtonElement>('btnModalPickFile'),
    btnPickLocalVideo: getElement<HTMLButtonElement>('btnPickLocalVideo'),
    directVideoUrl: getElement<HTMLInputElement>('directVideoUrl'),
    btnLoadUrl: getElement<HTMLButtonElement>('btnLoadUrl'),
    btnEmptyImportData: getElement<HTMLButtonElement>('btnEmptyImportData'),
    btnExportJson: getElement<HTMLButtonElement>('btnExportJson'),
    btnImportData: getElement<HTMLButtonElement>('btnImportData'),
    btnShortcuts: getElement<HTMLButtonElement>('btnShortcuts'),
    btnCloseShortcuts: getElement<HTMLButtonElement>('btnCloseShortcuts'),
    shortcutsModal: getElement('shortcutsModal'),
    toast: getElement('toast'),
    toastMessage: getElement('toastMessage'),
  };
}
