import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const tagsSource = await readFile(
  new URL('../src/tags.ts', import.meta.url),
  'utf8',
);
const chaptersSource = await readFile(
  new URL('../src/chapters.ts', import.meta.url),
  'utf8',
);
const mediaSource = await readFile(
  new URL('../src/media.ts', import.meta.url),
  'utf8',
);
const mainSource = await readFile(
  new URL('../src/main.ts', import.meta.url),
  'utf8',
);
const appMarkup = await readFile(
  new URL('../src/index.html', import.meta.url),
  'utf8',
);
const appStyles = await readFile(
  new URL('../src/styles.css', import.meta.url),
  'utf8',
);

function createElement() {
  return {
    textContent: '',
    innerHTML: '',
    classList: {
      hidden: false,
      mobileEditOpen: false,
      toggle(name, force) {
        const key = name === 'hidden' ? 'hidden' : 'mobileEditOpen';
        this[key] = force ?? !this[key];
      },
    },
  };
}

function createPlaybackContext() {
  const state = {
    chapters: [
      {
        id: 'ch-1',
        timestamp: 0,
        title: 'Opening',
        comment: 'First note #opening',
        tags: ['#opening'],
      },
      {
        id: 'ch-2',
        timestamp: 10,
        title: 'Finale',
        comment: 'Second note #finale',
        tags: ['#finale'],
      },
      {
        id: 'ch-3',
        timestamp: 20,
        title: 'Credits',
        comment: 'Third note #credits',
        tags: ['#credits'],
      },
    ],
    currentVideoUrl: 'video.mp4',
    selectedTags: new Set(),
    matchMode: 'ANY',
    searchQuery: '',
    activeChapterId: 'ch-1',
    isEditingComment: false,
  };
  const scrolledCards = [];
  const els = {
    currentTimeBadge: createElement(),
    authorCommentEditor: createElement(),
    btnEditComment: createElement(),
    btnFullscreen: createElement(),
    authorCommentInput: {
      value: '',
      innerHTML: '',
      textContent: '',
      selectionStart: 0,
    },
    chapterCountBadge: createElement(),
    btnClearFilters: createElement(),
    tagFilterBar: createElement(),
    chapterWarning: {
      classList: {
        toggle(name, hidden) {
          this.hidden = hidden;
        },
      },
    },
    chapterList: {
      innerHTML: '',
      querySelector() {
        return { scrollIntoView: () => scrolledCards.push(true) };
      },
    },
    videoPlayer: {
      currentTime: 0,
      duration: 25,
      playbackRate: 1,
      paused: true,
      playCalls: 0,
      pauseCalls: 0,
      hidden: false,
      classList: {
        hidden: false,
        contains() {
          return this.hidden;
        },
      },
      play() {
        this.playCalls += 1;
        return Promise.resolve();
      },
      pause() {
        this.pauseCalls += 1;
      },
    },
    playThroughChaptersToggle: { checked: true },
  };
  const context = {
    Loci: { state, els },
    state,
    els,
    document: {
      getElementById: () => null,
      createElement: () => ({
        set textContent(value) {
          this.innerHTML = String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;');
        },
      }),
    },
  };

  for (const source of [tagsSource, chaptersSource, mediaSource]) {
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.None,
      },
    }).outputText;
    vm.runInNewContext(compiled, context);
  }
  context.extractTags = context.Loci.extractTags;
  for (const name of [
    'clearAllFilters',
    'escapeHtml',
    'formatTime',
    'getTagBadgeClasses',
    'normalizeTag',
    'renderCommentWithClickableTags',
    'renderEditableComment',
    'replaceTagSuggestion',
    'renderChapters',
    'saveActiveChapterComment',
    'cancelCommentEdit',
    'toggleTagFilter',
    'isEditableKeyboardTarget',
    'setPlaybackSpeed',
    'enterVideoFullscreen',
    'handleKeyboardShortcut',
    'updatePlayThroughForUnsavedComment',
    'updateChapterCommentEditor',
    'jumpToChapter',
    'jumpRelativeChapter',
    'handlePlaybackTimeUpdate',
    'handlePlaybackEnded',
  ]) {
    context[name] = context.Loci[name];
  }

  return { app: context.Loci, els, scrolledCards };
}

test('playback chapter transitions update the active chapter and its sidebar comment', () => {
  const { app, els, scrolledCards } = createPlaybackContext();
  els.videoPlayer.currentTime = 12;

  app.handlePlaybackTimeUpdate();

  assert.equal(app.state.activeChapterId, 'ch-2');
  assert.match(els.chapterList.innerHTML, /Second note/);
  assert.equal(els.currentTimeBadge.textContent, 'Chapter 2');
  assert.equal(scrolledCards.length, 1);
});

test('Next selects the next chapter for review', () => {
  const { app, els } = createPlaybackContext();

  app.jumpRelativeChapter(1);

  assert.equal(app.state.activeChapterId, 'ch-2');
  assert.equal(els.videoPlayer.currentTime, 10);
});

test('chapter sidebar shows chapter comments and tags without a duplicate spotlight', () => {
  const { app, els } = createPlaybackContext();

  app.renderChapters();

  assert.match(els.chapterList.innerHTML, /First note/);
  assert.equal(
    (els.chapterList.innerHTML.match(/data-inline-tag=/g) || []).length,
    3,
  );
  assert.doesNotMatch(els.chapterList.innerHTML, /flex flex-wrap gap-1 mt-2/);
  assert.doesNotMatch(
    appMarkup,
    /id="activeChapterPanel"|id="activeChapterTitle"|id="activeChapterComment"/,
  );
});

test('tapping a tag in a chapter comment filters the review list', () => {
  const { app, els } = createPlaybackContext();

  app.renderChapters();
  app.toggleTagFilter('#opening');

  assert.match(mainSource, /closest<HTMLElement>\('\[data-inline-tag\]'\)/);
  assert.match(els.chapterList.innerHTML, /First note/);
  assert.doesNotMatch(els.chapterList.innerHTML, /Second note/);
  assert.deepEqual(
    app.getFilteredChapters().map(({ id }) => id),
    ['ch-1'],
  );
});

test('chapter cards do not expose chapter creation or deletion controls', () => {
  const { app, els } = createPlaybackContext();

  app.renderChapters();

  assert.doesNotMatch(els.chapterList.innerHTML, /data-edit-id|data-delete-id/);
  assert.doesNotMatch(appMarkup, /btnAddAtCurrentTime|btnDeleteChapter/i);
});

test('tag typeahead suggests existing tags at the active comment token', () => {
  const { app } = createPlaybackContext();
  const comment = 'Review @jo';

  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        app.getTagSuggestions(comment, comment.length, [
          '@John',
          '@jones',
          '#captions',
          '@John',
        ]),
      ),
    ),
    {
      start: 7,
      end: 10,
      suggestions: ['@John', '@jones'],
    },
  );
  assert.equal(app.getTagSuggestions('Review @John', 12, ['@John']), null);
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(app.getTagSuggestions('Review @john', 12, ['@John'])),
    ).suggestions,
    ['@John'],
  );
  assert.deepEqual(Array.from(app.extractTags('Review @John and @john', '')), [
    '@John',
    '@john',
  ]);
  assert.equal(
    app.replaceTagSuggestion('Review @jo please', 7, 10, '@John'),
    'Review @John please',
  );
  assert.equal(
    app.getTagSuggestions('A URL https://example.com', 8, ['@coach']),
    null,
  );
  assert.equal(app.getTagSuggestions('Review #', 8, ['#opening']), null);
  assert.match(
    appMarkup,
    /id="authorCommentInput"[^>]*aria-autocomplete="list"/,
  );
  assert.match(appMarkup, /id="tagSuggestions"[^>]*role="listbox"/);
  assert.match(appMarkup, /id="authorCommentInput"[^>]*contenteditable="true"/);
  assert.match(appStyles, /background: #ffffff !important/);
  assert.match(
    app.renderEditableComment('Hello @Dylan and #badpass'),
    /inline-flex.*(?:emerald|indigo).*@Dylan/,
  );
  assert.match(mainSource, /authorCommentInput\.addEventListener\('input'/);
  assert.match(mainSource, /authorCommentInput\.addEventListener\('keydown'/);
  assert.match(
    mainSource,
    /selectTagSuggestion\(\s*options\[activeTagSuggestionIndex\]\.dataset\.tagSuggestion/,
  );
});

test('chapter search and tag filters support ANY, ALL, and clearing all criteria', () => {
  const { app, els } = createPlaybackContext();
  app.state.chapters[0].tags = ['#opening', '@coach'];
  app.state.chapters[1].tags = ['#finale'];
  app.state.chapters[2].tags = ['#credits', '@coach'];

  app.state.selectedTags = new Set(['#opening', '@coach']);
  assert.deepEqual(
    app.getFilteredChapters().map(({ id }) => id),
    ['ch-1', 'ch-3'],
  );

  app.state.matchMode = 'ALL';
  assert.deepEqual(
    app.getFilteredChapters().map(({ id }) => id),
    ['ch-1'],
  );

  app.state.selectedTags.clear();
  app.state.searchQuery = 'THIRD NOTE';
  assert.deepEqual(
    app.getFilteredChapters().map(({ id }) => id),
    ['ch-3'],
  );
  app.state.searchQuery = '#finale';
  assert.deepEqual(
    app.getFilteredChapters().map(({ id }) => id),
    ['ch-2'],
  );

  els.searchInput = { value: '#finale' };
  app.state.selectedTags.add('#finale');
  app.clearAllFilters();
  assert.equal(app.state.searchQuery, '');
  assert.equal(els.searchInput.value, '');
  assert.equal(app.state.selectedTags.size, 0);
});

test('keyboard shortcuts control playback, seeking, and chapter navigation', () => {
  const { app, els } = createPlaybackContext();
  const press = (key, code, target = { tagName: 'BODY' }) => {
    let prevented = false;
    app.handleKeyboardShortcut({
      key,
      code,
      target,
      preventDefault() {
        prevented = true;
      },
    });
    return prevented;
  };

  assert.equal(press(' ', 'Space'), true);
  assert.equal(els.videoPlayer.playCalls, 1);
  els.videoPlayer.paused = false;
  press(' ', 'Space');
  assert.equal(els.videoPlayer.pauseCalls, 1);

  els.videoPlayer.currentTime = 2;
  press('ArrowLeft', 'ArrowLeft');
  assert.equal(els.videoPlayer.currentTime, 0);
  els.videoPlayer.currentTime = 22;
  press('ArrowRight', 'ArrowRight');
  assert.equal(els.videoPlayer.currentTime, 25);

  press('n', 'KeyN');
  assert.equal(app.state.activeChapterId, 'ch-2');
  press(']', 'BracketRight');
  assert.equal(app.state.activeChapterId, 'ch-3');
  press('p', 'KeyP');
  assert.equal(app.state.activeChapterId, 'ch-2');
  press('[', 'BracketLeft');
  assert.equal(app.state.activeChapterId, 'ch-1');

  const editablePrevented = press(' ', 'Space', { tagName: 'INPUT' });
  assert.equal(editablePrevented, false);
  assert.equal(els.videoPlayer.playCalls, 5);

  els.videoPlayer.classList.hidden = true;
  els.videoPlayer.currentTime = 10;
  assert.equal(press('ArrowRight', 'ArrowRight'), false);
  assert.equal(els.videoPlayer.currentTime, 10);
  assert.equal(press('n', 'KeyN'), true);
  assert.equal(app.state.activeChapterId, 'ch-2');
});

test('playback speed accepts supported rates and falls back to normal speed', () => {
  const { app, els } = createPlaybackContext();
  assert.match(mainSource, /playbackSpeed\.addEventListener\('change'/);
  assert.match(
    mainSource,
    /setPlaybackSpeed\(\(e\.currentTarget as HTMLSelectElement\)\.value\)/,
  );

  for (const speed of ['0.5', '0.75', '1', '1.25', '1.5', '2']) {
    app.setPlaybackSpeed(speed);
    assert.equal(els.videoPlayer.playbackRate, Number(speed));
  }
  app.setPlaybackSpeed('invalid');
  assert.equal(els.videoPlayer.playbackRate, 1);
});

test('full-screen playback uses iOS Safari support and the standard API fallback', async () => {
  const { app, els } = createPlaybackContext();
  let iosFullscreenCalls = 0;
  els.videoPlayer.webkitEnterFullscreen = () => {
    iosFullscreenCalls += 1;
  };
  await app.enterVideoFullscreen();
  assert.equal(iosFullscreenCalls, 1);

  let standardFullscreenCalls = 0;
  els.videoPlayer.webkitEnterFullscreen = undefined;
  els.videoPlayer.requestFullscreen = async () => {
    standardFullscreenCalls += 1;
  };
  await app.enterVideoFullscreen();
  assert.equal(standardFullscreenCalls, 1);
  assert.match(mainSource, /btnFullscreen\.addEventListener\('click'/);

  els.videoPlayer.requestFullscreen = undefined;
  await assert.rejects(app.enterVideoFullscreen(), /not supported/);
});

test('mobile comment editing stays out of review until explicitly opened', () => {
  const { app, els } = createPlaybackContext();

  assert.doesNotMatch(
    appMarkup,
    /workspaceModeSelector|authorModeRadio|reviewModeRadio/,
  );
  app.updateChapterCommentEditor(app.state.chapters[0]);
  assert.equal(els.authorCommentEditor.classList.hidden, false);
  assert.equal(els.authorCommentEditor.classList.mobileEditOpen, false);
  assert.match(
    appMarkup,
    /#authorCommentEditor:not\(\.mobile-edit-open\)\s*\{\s*display:\s*none;/,
  );
  assert.equal(els.btnEditComment.classList.hidden, false);
  assert.equal(els.authorCommentInput.value, 'First note #opening');

  app.state.isEditingComment = true;
  app.updateChapterCommentEditor(app.state.chapters[0]);
  assert.equal(els.authorCommentEditor.classList.mobileEditOpen, true);
  assert.equal(els.btnEditComment.classList.hidden, true);
  assert.match(mainSource, /btnEditComment\.addEventListener\('click'/);
  assert.match(mainSource, /btnCancelCommentEdit\.addEventListener\('click'/);

  app.cancelCommentEdit();
  assert.equal(els.authorCommentEditor.classList.mobileEditOpen, false);
  assert.equal(els.authorCommentInput.value, 'First note #opening');

  app.updateChapterCommentEditor(null);
  assert.equal(els.authorCommentEditor.classList.hidden, true);
});

test('global keyboard shortcuts ignore editable comment content', () => {
  const { app } = createPlaybackContext();

  assert.equal(
    app.isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true }),
    true,
  );
  assert.equal(
    app.isEditableKeyboardTarget({ tagName: 'SPAN', isContentEditable: true }),
    true,
  );
  assert.equal(
    app.isEditableKeyboardTarget({
      tagName: 'TEXTAREA',
      isContentEditable: false,
    }),
    true,
  );
  assert.equal(
    app.isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: false }),
    false,
  );
  assert.equal(app.isEditableKeyboardTarget(null), false);
});

test('comment editing saves all tag kinds without changing chapter markers', () => {
  const { app, els } = createPlaybackContext();
  els.authorCommentInput.value = 'Keep this moment #camera @John /repeat';

  assert.equal(
    app.saveActiveChapterComment(els.authorCommentInput.value),
    true,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(app.state.chapters[0])), {
    id: 'ch-1',
    timestamp: 0,
    title: 'Opening',
    comment: 'Keep this moment #camera @John /repeat',
    tags: ['#camera', '@John', '/repeat'],
  });
  assert.equal(app.state.isEditingComment, false);
  app.state.chapters.push({
    id: 'ch-lowercase',
    timestamp: 30,
    title: 'Lowercase mention',
    comment: 'Another note @john',
    tags: ['@john'],
  });
  app.state.selectedTags.add('@John');
  assert.deepEqual(
    app.getFilteredChapters().map(({ id }) => id),
    ['ch-1'],
  );
  app.state.activeChapterId = null;
  assert.equal(app.saveActiveChapterComment('No selection'), false);
});

test('unsaved comments disable play-through and restore its previous setting when saved', () => {
  const { app, els } = createPlaybackContext();
  els.authorCommentInput.value = 'Draft note';
  app.updatePlayThroughForUnsavedComment();

  assert.equal(els.playThroughChaptersToggle.checked, false);
  assert.equal(els.playThroughChaptersToggle.disabled, true);

  els.videoPlayer.currentTime = 12;
  app.handlePlaybackTimeUpdate();

  assert.equal(app.state.activeChapterId, 'ch-1');
  assert.equal(els.videoPlayer.currentTime, 0);
  assert.equal(els.authorCommentInput.value, 'Draft note');

  assert.equal(
    app.saveActiveChapterComment(els.authorCommentInput.value),
    true,
  );

  assert.equal(app.state.chapters[0].comment, 'Draft note');
  assert.equal(els.playThroughChaptersToggle.checked, true);
  assert.equal(els.playThroughChaptersToggle.disabled, false);
});

test('resolving an unsaved comment preserves a previously unchecked play-through setting', () => {
  const { app, els } = createPlaybackContext();
  els.playThroughChaptersToggle.checked = false;
  els.authorCommentInput.value = 'Draft note';
  app.updatePlayThroughForUnsavedComment();
  assert.equal(els.playThroughChaptersToggle.disabled, true);

  els.authorCommentInput.value = app.state.chapters[0].comment;
  app.updatePlayThroughForUnsavedComment();

  assert.equal(els.playThroughChaptersToggle.checked, false);
  assert.equal(els.playThroughChaptersToggle.disabled, false);
});

test('a loaded video warns when it has no chapters and clears the warning when chapters are available', () => {
  const { app, els } = createPlaybackContext();
  app.state.chapters = [];
  app.state.activeChapterId = null;

  app.renderAll();

  assert.equal(els.chapterWarning.classList.hidden, false);

  app.state.chapters = [
    { id: 'ch-1', timestamp: 0, title: 'Opening', comment: '', tags: [] },
  ];
  app.state.activeChapterId = 'ch-1';
  app.renderAll();

  assert.equal(els.chapterWarning.classList.hidden, true);
});

test('play-through control selects chapter looping or filtered playback', () => {
  const { app, els } = createPlaybackContext();
  app.updateChapterCommentEditor(app.state.chapters[0]);
  els.playThroughChaptersToggle.checked = false;
  els.videoPlayer.currentTime = 12;

  app.handlePlaybackTimeUpdate();

  assert.equal(els.videoPlayer.currentTime, 0);
  assert.equal(app.state.activeChapterId, 'ch-1');

  els.videoPlayer.currentTime = 12;
  els.playThroughChaptersToggle.checked = true;
  app.handlePlaybackTimeUpdate();

  assert.equal(app.state.activeChapterId, 'ch-2');
  assert.equal(els.currentTimeBadge.textContent, 'Chapter 2');
  assert.equal(els.videoPlayer.currentTime, 12);

  els.playThroughChaptersToggle.checked = false;
  app.handlePlaybackEnded();
  assert.equal(els.videoPlayer.currentTime, 10);
  assert.equal(els.videoPlayer.playCalls, 1);
  assert.match(appMarkup, /id="playThroughChaptersToggle"/);
  assert.match(appMarkup, /Play through matches/);
  assert.match(
    appMarkup,
    /When off, playback repeats the current chapter.*When on, playback continues through chapters matching the current filters/,
  );
});

test('play-through skips chapters excluded by the current filters', () => {
  const { app, els } = createPlaybackContext();
  app.state.selectedTags.add('#credits');
  els.videoPlayer.currentTime = 12;

  app.handlePlaybackTimeUpdate();

  assert.equal(els.videoPlayer.currentTime, 20);
  assert.equal(els.videoPlayer.pauseCalls, 0);

  const noLaterMatch = createPlaybackContext();
  noLaterMatch.app.state.selectedTags.add('#opening');
  noLaterMatch.els.videoPlayer.currentTime = 12;
  noLaterMatch.app.handlePlaybackTimeUpdate();

  assert.equal(noLaterMatch.els.videoPlayer.pauseCalls, 1);
});
