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
    classList: {
      hidden: false,
      toggle(name, force) {
        this.hidden = force ?? !this.hidden;
      },
    },
  };
}

function createPlaybackContext() {
  const state = {
    chapters: [
      { id: 'ch-1', timestamp: 0, title: 'Opening', comment: 'First note #opening', tags: ['#opening'] },
      { id: 'ch-2', timestamp: 10, title: 'Finale', comment: 'Second note #finale', tags: ['#finale'] },
      { id: 'ch-3', timestamp: 20, title: 'Credits', comment: 'Third note #credits', tags: ['#credits'] },
    ],
    currentVideoUrl: 'video.mp4',
    selectedTags: new Set(),
    matchMode: 'ANY',
    searchQuery: '',
    activeChapterId: 'ch-1',
  };
  const scrolledCards = [];
  const els = {
    currentTimeBadge: createElement(),
    authorCommentEditor: createElement(),
    authorCommentInput: { value: '', innerHTML: '', textContent: '', selectionStart: 0 },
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

  for (const source of [tagsSource, chaptersSource]) {
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
    }).outputText;
    vm.runInNewContext(compiled, context);
  }
  context.extractTags = context.ChapterVault.extractTags;
  for (const name of [
    'clearAllFilters',
    'escapeHtml',
    'formatTime',
    'getTagBadgeClasses',
    'normalizeTag',
    'renderCommentWithClickableTags',
    'renderEditableComment',
    'renderChapters',
    'saveActiveChapterComment',
    'isEditableKeyboardTarget',
    'updatePlayThroughForUnsavedComment',
    'updateChapterCommentEditor',
    'jumpToChapter',
    'jumpRelativeChapter',
    'handlePlaybackTimeUpdate',
    'handlePlaybackEnded',
  ]) {
    context[name] = context.ChapterVault[name];
  }

  return { app: context.ChapterVault, els, scrolledCards };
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
  assert.equal((els.chapterList.innerHTML.match(/data-inline-tag=/g) || []).length, 3);
  assert.doesNotMatch(els.chapterList.innerHTML, /flex flex-wrap gap-1 mt-2/);
  assert.doesNotMatch(appMarkup, /id="activeChapterPanel"|id="activeChapterTitle"|id="activeChapterComment"/);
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
    JSON.parse(JSON.stringify(app.getTagSuggestions(
      comment,
      comment.length,
      ['@John', '@jones', '#captions', '@John'],
    ))),
    {
      start: 7,
      end: 10,
      suggestions: ['@John', '@jones'],
    },
  );
  assert.equal(app.getTagSuggestions('Review @John', 12, ['@John']), null);
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.getTagSuggestions('Review @john', 12, ['@John']))).suggestions,
    ['@John'],
  );
  assert.deepEqual(Array.from(app.extractTags('Review @John and @john', '')), ['@John', '@john']);
  assert.match(appMarkup, /id="authorCommentInput"[^>]*aria-autocomplete="list"/);
  assert.match(appMarkup, /id="tagSuggestions" role="listbox"/);
  assert.match(appMarkup, /id="authorCommentInput"[^>]*contenteditable="true"/);
  assert.match(appMarkup, /background: #ffffff !important/);
  assert.match(app.renderEditableComment('Hello @Dylan and #badpass'), /inline-flex.*(?:emerald|indigo).*@Dylan/);
});

test('comment editing is always available for an open chapter and hidden without one', () => {
  const { app, els } = createPlaybackContext();

  assert.doesNotMatch(appMarkup, /workspaceModeSelector|authorModeRadio|reviewModeRadio/);
  app.updateChapterCommentEditor(app.state.chapters[0]);
  assert.equal(els.authorCommentEditor.classList.hidden, false);
  assert.equal(els.authorCommentInput.value, 'First note #opening');

  app.updateChapterCommentEditor(null);
  assert.equal(els.authorCommentEditor.classList.hidden, true);
});

test('global keyboard shortcuts ignore editable comment content', () => {
  const { app } = createPlaybackContext();

  assert.equal(app.isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(app.isEditableKeyboardTarget({ tagName: 'SPAN', isContentEditable: true }), true);
  assert.equal(app.isEditableKeyboardTarget({ tagName: 'TEXTAREA', isContentEditable: false }), true);
  assert.equal(app.isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: false }), false);
  assert.equal(app.isEditableKeyboardTarget(null), false);
});

test('single-mode comment editing saves the selected chapter without changing its chapter markers', () => {
  const { app, els } = createPlaybackContext();
  els.authorCommentInput.value = 'Keep this moment #camera @John';

  assert.equal(app.saveActiveChapterComment(els.authorCommentInput.value), true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.state.chapters[0])),
    {
      id: 'ch-1',
      timestamp: 0,
      title: 'Opening',
      comment: 'Keep this moment #camera @John',
      tags: ['#camera', '@John'],
    },
  );
  app.state.chapters.push({
    id: 'ch-lowercase',
    timestamp: 30,
    title: 'Lowercase mention',
    comment: 'Another note @john',
    tags: ['@john'],
  });
  app.state.selectedTags.add('@John');
  assert.deepEqual(app.getFilteredChapters().map(({ id }) => id), ['ch-1']);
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

  assert.equal(app.saveActiveChapterComment(els.authorCommentInput.value), true);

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

  app.state.chapters = [{ id: 'ch-1', timestamp: 0, title: 'Opening', comment: '', tags: [] }];
  app.state.activeChapterId = 'ch-1';
  app.renderAll();

  assert.equal(els.chapterWarning.classList.hidden, true);
});

test('disabling play-through loops the active chapter, and enabling it advances chapters', () => {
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
