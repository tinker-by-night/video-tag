import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const tagsSource = await readFile(new URL('../src/tags.ts', import.meta.url), 'utf8');
const chaptersSource = await readFile(new URL('../src/chapters.ts', import.meta.url), 'utf8');
const appMarkup = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');

function createElement() {
  return {
    textContent: '',
    innerHTML: '',
    classList: { toggle() {} },
  };
}

function createPlaybackContext() {
  const state = {
    chapters: [
      { id: 'ch-1', timestamp: 0, title: 'Opening', comment: 'First note #opening', tags: ['#opening'] },
      { id: 'ch-2', timestamp: 10, title: 'Finale', comment: 'Second note #finale', tags: ['#finale'] },
      { id: 'ch-3', timestamp: 20, title: 'Credits', comment: 'Third note #credits', tags: ['#credits'] },
    ],
    mode: 'review',
    selectedTags: new Set(),
    matchMode: 'ANY',
    searchQuery: '',
    activeChapterId: 'ch-1',
  };
  const scrolledCards = [];
  const els = {
    currentTimeBadge: createElement(),
    activeChapterNum: createElement(),
    activeChapterTime: createElement(),
    activeChapterTitle: createElement(),
    activeChapterComment: {
      ...createElement(),
      classList: {
        toggle(name, hidden) {
          this[name] = hidden;
        },
      },
    },
    chapterCountBadge: createElement(),
    btnClearFilters: createElement(),
    authorFormContainer: {
      ...createElement(),
      classList: {
        add() { this.hidden = true; },
        remove() { this.hidden = false; },
      },
    },
    btnAddAtCurrentTime: createElement(),
    btnToggleMode: createElement(),
    editChapterId: { value: '' },
    inputTimestamp: { value: '', required: true },
    inputTitle: { value: '', required: true },
    inputComment: { value: '', focus() {}, setAttribute() {} },
    tagSuggestions: { innerHTML: '', classList: { add() {} } },
    chapterMetadataFields: { classList: { add() {}, remove() {} } },
    btnCancelEdit: { classList: { add() {}, remove() {} } },
    formHeading: createElement(),
    btnSaveChapter: createElement(),
    btnModeEdit: createElement(),
    btnModeReview: createElement(),
    chapterList: {
      innerHTML: '',
      querySelector() {
        return { scrollIntoView: () => scrolledCards.push(true) };
      },
    },
    videoPlayer: {
      currentTime: 0,
      playCalls: 0,
      pauseCalls: 0,
      classList: { contains: () => false },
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
    ChapterVault: { state, els },
    state,
    els,
    document: {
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

  for (const source of [tagsSource, chaptersSource]) {
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
    }).outputText;
    vm.runInNewContext(compiled, context);
  }
  for (const name of [
    'clearAllFilters',
    'escapeHtml',
    'extractTags',
    'formatTime',
    'getTagBadgeClasses',
    'normalizeTag',
    'renderCommentWithClickableTags',
    'renderChapters',
    'resetForm',
    'hideTagSuggestions',
    'populateChapterEditor',
    'setMode',
    'startEditingChapter',
    'updateActiveChapterSpotlight',
    'updateChapterComment',
    'jumpToChapter',
    'jumpRelativeChapter',
    'handlePlaybackTimeUpdate',
    'handlePlaybackEnded',
  ]) {
    context[name] = context.ChapterVault[name];
  }

  return { app: context.ChapterVault, els, scrolledCards };
}

test('playback chapter transitions update the active chapter comment', () => {
  const { app, els, scrolledCards } = createPlaybackContext();
  els.videoPlayer.currentTime = 12;

  app.handlePlaybackTimeUpdate();

  assert.equal(app.state.activeChapterId, 'ch-2');
  assert.equal(els.activeChapterTitle.textContent, 'Finale');
  assert.match(els.activeChapterComment.innerHTML, /Second note/);
  assert.equal(els.currentTimeBadge.textContent, 'Chapter 2');
  assert.equal(scrolledCards.length, 1);
});

test('Next updates the comment authoring form to the selected chapter', () => {
  const { app, els } = createPlaybackContext();
  app.state.mode = 'edit';

  app.jumpRelativeChapter(1);

  assert.equal(app.state.activeChapterId, 'ch-2');
  assert.equal(els.editChapterId.value, 'ch-2');
  assert.equal(els.formHeading.textContent, 'Chapter 2 Comments');
  assert.equal(els.inputComment.value, 'Second note #finale');
});

test('editing a chapter moves legacy separate tags into the comment text', () => {
  const { app, els } = createPlaybackContext();
  const chapter = app.state.chapters[0];
  chapter.comment = 'First note';
  chapter.tags = ['#opening', '@sam'];
  app.state.mode = 'edit';

  app.jumpToChapter(chapter.id, false);

  assert.equal(els.inputComment.value, 'First note\n#opening @sam');
});

test('chapter sidebar shows comment tags only once', () => {
  const { app, els } = createPlaybackContext();

  app.renderChapters();
  app.updateActiveChapterSpotlight(app.state.chapters[0]);

  assert.match(els.chapterList.innerHTML, /First note/);
  assert.equal((els.chapterList.innerHTML.match(/data-inline-tag=/g) || []).length, 3);
  assert.doesNotMatch(els.chapterList.innerHTML, /flex flex-wrap gap-1 mt-2/);
  assert.equal((els.activeChapterComment.innerHTML.match(/data-inline-tag=/g) || []).length, 1);
  assert.doesNotMatch(appMarkup, /id="activeChapterTags"/);
});

test('active chapter comment is displayed only in review mode, not alongside the editable comment', () => {
  const { app, els } = createPlaybackContext();

  app.setMode('edit');
  assert.equal(els.btnToggleMode.textContent, 'Review');
  assert.equal(els.authorFormContainer.classList.hidden, false);
  assert.equal(els.activeChapterComment.classList.hidden, true);
  assert.equal(els.inputComment.value, 'First note #opening');

  app.setMode('review');
  assert.equal(els.btnToggleMode.textContent, 'Authoring');
  assert.equal(els.activeChapterComment.classList.hidden, false);
});

test('disabling play-through loops the active chapter, and enabling it advances chapters', () => {
  const { app, els } = createPlaybackContext();
  app.updateActiveChapterSpotlight(app.state.chapters[0]);
  els.playThroughChaptersToggle.checked = false;
  els.videoPlayer.currentTime = 12;

  app.handlePlaybackTimeUpdate();

  assert.equal(els.videoPlayer.currentTime, 0);
  assert.equal(app.state.activeChapterId, 'ch-1');
  assert.equal(els.activeChapterTitle.textContent, 'Opening');

  els.videoPlayer.currentTime = 12;
  els.playThroughChaptersToggle.checked = true;
  app.handlePlaybackTimeUpdate();

  assert.equal(app.state.activeChapterId, 'ch-2');
  assert.equal(els.activeChapterTitle.textContent, 'Finale');
  assert.equal(els.videoPlayer.currentTime, 12);

  els.playThroughChaptersToggle.checked = false;
  app.handlePlaybackEnded();
  assert.equal(els.videoPlayer.currentTime, 10);
  assert.equal(els.videoPlayer.playCalls, 1);
  assert.match(appMarkup, /id="playThroughChaptersToggle"/);
  assert.match(appMarkup, /Play through chapters/);
  assert.match(appMarkup, /When off, playback repeats the current chapter.*When on, playback continues through chapters matching the current filters/);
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
