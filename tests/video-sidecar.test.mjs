import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const mediaSource = await readFile(new URL('../src/media.ts', import.meta.url), 'utf8');
const tagsSource = await readFile(new URL('../src/tags.ts', import.meta.url), 'utf8');
const stateSource = await readFile(new URL('../src/state.ts', import.meta.url), 'utf8');
const chaptersSource = await readFile(new URL('../src/chapters.ts', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
const appMarkup = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');

function createMediaContext() {
  const hiddenStates = new Map();
  const workspaceElement = (name) => ({
    classList: {
      add(token) {
        hiddenStates.set(name, token);
      },
      remove(token) {
        hiddenStates.delete(name);
      },
    },
  });
  const clickedSidecarInput = {
    clickCount: 0,
    dataset: {},
    click() { this.clickCount += 1; },
  };
  const clickedVideoInput = {
    clickCount: 0,
    click() { this.clickCount += 1; },
  };
  const state = {
    chapters: [{ id: 'old', timestamp: 0, title: 'Old video', comment: 'Stale comment', tags: [] }],
    selectedTags: new Set(['#old']),
    searchQuery: 'stale',
    activeChapterId: 'old',
    currentVideoUrl: null,
    currentVideoName: null,
  };
  const els = {
    sidecarFileInput: clickedSidecarInput,
    videoFileInput: clickedVideoInput,
    projectFileInput: { clickCount: 0, click() { this.clickCount += 1; } },
    videoHeaderActions: workspaceElement('header'),
    videoUtilityBar: workspaceElement('utility'),
    activeChapterPanel: workspaceElement('active'),
    chapterSidebar: workspaceElement('sidebar'),
    videoPlayer: { src: '', classList: { remove() {} } },
    videoEmptyState: { classList: { add() {} } },
    loadedVideoName: { textContent: '' },
    videoModal: { classList: { add() {} } },
  };
  const context = {
    ChapterVault: { state, els },
    state,
    els,
    URL: {
      createObjectURL: () => 'blob:video',
      revokeObjectURL() {},
    },
    readMp4Chapters: async () => [],
    showToast() {},
    renderAll() {},
    FileReader: class {
      readAsText(file) {
        this.result = file.contents;
        this.onload();
      }
    },
    console,
  };
  for (const source of [tagsSource, chaptersSource, mediaSource]) {
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
    }).outputText;
    vm.runInNewContext(compiled, context);
  }
  context.parseTimestamp = context.ChapterVault.parseTimestamp;
  context.extractTags = context.ChapterVault.extractTags;
  return { app: context.ChapterVault, els, hiddenStates };
}

test('opening a video clears previous comments and prompts for its matching JSON sidecar', () => {
  const { app, els, hiddenStates } = createMediaContext();

  assert.equal(app.getSidecarFilename('review.cut.mp4'), 'review.cut.json');
  app.loadLocalVideoFile({ name: 'review.cut.mp4', size: 1024 });

  assert.deepEqual(Array.from(app.state.chapters), []);
  assert.equal(app.state.activeChapterId, null);
  assert.equal(app.state.currentVideoName, 'review.cut.mp4');
  assert.equal(els.sidecarFileInput.dataset.expectedName, 'review.cut.json');
  assert.equal(els.sidecarFileInput.clickCount, 1);
  assert.equal(hiddenStates.size, 0);
  assert.match(appMarkup, /id="sidecarFileInput" type="file" accept="\.json,application\/json"/);
});

test('landing page hides video-only controls and keeps only video-opening actions', () => {
  assert.match(appMarkup, /id="videoHeaderActions" class="hidden/);
  assert.match(appMarkup, /id="videoUtilityBar" class="hidden/);
  assert.match(appMarkup, /id="activeChapterPanel" class="hidden/);
  assert.match(appMarkup, /id="chapterSidebar" class="hidden/);
  assert.match(appMarkup, /id="btnPickLocalVideo"/);
  assert.match(appMarkup, /id="btnOpenExistingJson"/);
  assert.match(appMarkup, /id="projectFileInput" type="file" accept="\.json,application\/json"/);
  assert.match(appMarkup, /id="btnLandingOpenUrl"/);
  assert.doesNotMatch(appMarkup, /id="btnEmptyImportData"/);
  assert.match(appMarkup, /Choose a video that already has chapter markers/);
  assert.match(appMarkup, /id="chapterWarning" role="alert"/);
});

test('only the JSON file matching the selected video can load its chapters', () => {
  const { app } = createMediaContext();
  const json = JSON.stringify({
    chapters: [{ id: 'matching', timestamp: 12, title: 'Scene', comment: 'Keep this #scene @John', tags: ['@John'] }],
  });

  app.handleImportFile({ name: 'other.json', contents: json }, 'review.cut.json');
  assert.deepEqual(Array.from(app.state.chapters, ({ id }) => id), ['old']);

  app.handleImportFile({ name: 'review.cut.json', contents: json }, 'review.cut.json');
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.state.chapters)),
    [{ id: 'matching', timestamp: 12, title: 'Scene', comment: 'Keep this #scene @John', tags: ['@John', '#scene'] }],
  );
  assert.equal(app.state.activeChapterId, 'matching');
});

test('opening a JSON sidecar first prompts for and opens its matching video', () => {
  const { app, els } = createMediaContext();
  const sidecar = {
    name: 'review.cut.json',
    contents: JSON.stringify({
      chapters: [{ id: 'loaded', timestamp: 14, title: 'Scene', comment: 'Review #scene', tags: [] }],
    }),
  };

  app.openProjectFromJson(sidecar);

  assert.equal(els.projectFileInput.clickCount, 0);
  assert.equal(els.videoFileInput.clickCount, 1);
  assert.equal(els.sidecarFileInput.clickCount, 0);

  app.loadVideoForProject({ name: 'review.cut.mp4', size: 1024 });

  assert.equal(app.state.currentVideoName, 'review.cut.mp4');
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.state.chapters)),
    [{ id: 'loaded', timestamp: 14, title: 'Scene', comment: 'Review #scene', tags: ['#scene'] }],
  );
  assert.equal(els.sidecarFileInput.clickCount, 0);
});

test('opening a mismatched video keeps the selected JSON pending and asks again', () => {
  const { app, els } = createMediaContext();
  app.openProjectFromJson({ name: 'review.json', contents: '{"chapters":[]}' });

  app.loadVideoForProject({ name: 'other.mp4', size: 1024 });

  assert.equal(app.state.currentVideoUrl, null);
  assert.equal(els.videoFileInput.clickCount, 2);
  assert.equal(els.sidecarFileInput.clickCount, 0);
});

test('chapters are not restored from browser storage on app startup', () => {
  assert.doesNotMatch(chaptersSource, /localStorage/);
  assert.doesNotMatch(mainSource, /loadFromStorage/);
  assert.doesNotMatch(stateSource, /STORAGE_KEY/);
});
