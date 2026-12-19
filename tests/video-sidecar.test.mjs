import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const mediaSource = await readFile(new URL('../src/media.ts', import.meta.url), 'utf8');
const tagsSource = await readFile(new URL('../src/tags.ts', import.meta.url), 'utf8');
const stateSource = await readFile(new URL('../src/state.ts', import.meta.url), 'utf8');
const chaptersSource = await readFile(new URL('../src/chapters.ts', import.meta.url), 'utf8');
const projectsSource = await readFile(new URL('../src/projects.ts', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
const appMarkup = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');

function createMediaContext({ indexedDB } = {}) {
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
    currentVideoHandle: null,
  };
  const els = {
    videoFileInput: clickedVideoInput,
    videoHeaderActions: workspaceElement('header'),
    videoUtilityBar: workspaceElement('utility'),
    chapterSidebar: workspaceElement('sidebar'),
    videoPlayer: { src: '', classList: { remove() {} } },
    videoEmptyState: { classList: { add() {} } },
    loadedVideoName: { textContent: '' },
    videoModal: { classList: { add() {} } },
    recentProjectsList: {
      children: [],
      replaceChildren(...children) { this.children = children; },
      innerHTML: '',
    },
  };
  const window = {};
  if (indexedDB) window.indexedDB = indexedDB;
  const context = {
    ChapterVault: { state, els },
    state,
    els,
    window,
    indexedDB,
    crypto: { randomUUID: () => 'recent-id' },
    DOMException,
    document: {
      createElement: () => ({
        dataset: {},
        append(...children) { this.children = children; },
        setAttribute(name, value) { this.attributes ??= {}; this.attributes[name] = value; },
      }),
    },
    URL: {
      createObjectURL: () => 'blob:video',
      revokeObjectURL() {},
    },
    readMp4Chapters: async () => [],
    showToast() {},
    renderAll() {},
    console,
  };
  for (const source of [tagsSource, chaptersSource, projectsSource, mediaSource]) {
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
    }).outputText;
    vm.runInNewContext(compiled, context);
  }
  context.parseTimestamp = context.ChapterVault.parseTimestamp;
  context.extractTags = context.ChapterVault.extractTags;
  for (const name of [
    'rememberRecentProject',
    'deleteRecentProject',
    'chooseImportFile',
    'getSidecarFilename',
    'loadLocalVideoFile',
    'handleImportFile',
  ]) {
    context[name] = context.ChapterVault[name];
  }
  return { app: context.ChapterVault, els, hiddenStates, context };
}

function createIndexedDbMock() {
  const records = new Map();
  const database = {
    createObjectStore() {},
    close() {},
    transaction() {
      const transaction = {};
      const objectStore = {
        getAll() {
          const request = {};
          queueMicrotask(() => {
            request.result = Array.from(records.values());
            request.onsuccess?.();
            transaction.oncomplete?.();
          });
          return request;
        },
        put(record) {
          queueMicrotask(() => {
            records.set(record.id, record);
            transaction.oncomplete?.();
          });
        },
        delete(id) {
          queueMicrotask(() => {
            records.delete(id);
            transaction.oncomplete?.();
          });
        },
      };
      transaction.objectStore = () => objectStore;
      return transaction;
    },
  };
  return {
    records,
    open() {
      const request = {};
      queueMicrotask(() => {
        request.result = database;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

test('opening a video clears previous comments without prompting for another file', () => {
  const { app, els, hiddenStates } = createMediaContext();

  assert.equal(app.getSidecarFilename('review.cut.mp4'), 'review.cut.json');
  app.loadLocalVideoFile({ name: 'review.cut.mp4', size: 1024 });

  assert.deepEqual(Array.from(app.state.chapters), []);
  assert.equal(app.state.activeChapterId, null);
  assert.equal(app.state.currentVideoName, 'review.cut.mp4');
  assert.equal(els.videoFileInput.clickCount, 0);
  assert.equal(hiddenStates.size, 0);
  assert.match(appMarkup, /id="btnImportData"/);
  assert.doesNotMatch(appMarkup, /id="sidecarFileInput"/);
});

test('landing page hides video-only controls and keeps only video-opening actions', () => {
  assert.match(appMarkup, /id="videoHeaderActions" class="hidden/);
  assert.match(appMarkup, /id="videoUtilityBar" class="hidden/);
  assert.doesNotMatch(appMarkup, /id="activeChapterPanel"/);
  assert.match(appMarkup, /id="chapterSidebar" class="hidden/);
  assert.match(appMarkup, /id="btnPickLocalVideo"/);
  assert.match(appMarkup, /id="recentProjectsList"/);
  assert.doesNotMatch(appMarkup, /id="btnOpenExistingJson"|id="projectFileInput"|id="btnLandingOpenUrl"/);
  assert.doesNotMatch(appMarkup, /Use a Video Link|Open Existing JSON/);
  assert.match(appMarkup, /Choose a video that already has chapter markers/);
  assert.match(appMarkup, /id="chapterWarning" role="alert"/);
});

test('a separately chosen sidecar must match the video filename convention', async () => {
  const { app } = createMediaContext();
  const json = JSON.stringify({
    chapters: [{ id: 'matching', timestamp: 12, title: 'Scene', comment: 'Keep this #scene @John', tags: ['@John'] }],
  });

  const jsonFile = (name) => ({ name, text: async () => json });

  await app.handleImportFile(jsonFile('other.json'), 'review.cut.json');
  assert.deepEqual(Array.from(app.state.chapters, ({ id }) => id), ['old']);

  await app.handleImportFile(jsonFile('review.cut.json'), 'review.cut.json');
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.state.chapters)),
    [{ id: 'matching', timestamp: 12, title: 'Scene', comment: 'Keep this #scene @John', tags: ['@John', '#scene'] }],
  );
  assert.equal(app.state.activeChapterId, 'matching');
});

test('opening a recent project restores both files after permission is granted', async () => {
  const { app } = createMediaContext();
  const openedFiles = [];
  const makeHandle = (name, content) => {
    let permissionRequests = 0;
    return {
      name,
      get permissionRequests() { return permissionRequests; },
      queryPermission: async () => 'prompt',
      requestPermission: async () => {
        permissionRequests += 1;
        return 'granted';
      },
      getFile: async () => ({ name, text: async () => content }),
    };
  };
  const project = {
    id: 'project-id',
    videoName: 'review.mp4',
    sidecarName: 'review.json',
    videoHandle: makeHandle('review.mp4'),
    sidecarHandle: makeHandle('review.json'),
    lastOpened: 1,
  };

  await app.openRecentProjectFiles(project, async (video, sidecar) => {
    openedFiles.push(video.name, sidecar.name);
  });

  assert.deepEqual(openedFiles, ['review.mp4', 'review.json']);
  assert.equal(project.videoHandle.permissionRequests, 1);
  assert.equal(project.sidecarHandle.permissionRequests, 1);
});

test('selecting a video and JSON together saves and reopens their chapters as a recent project', async () => {
  const indexedDB = createIndexedDbMock();
  const { app, els, context } = createMediaContext({ indexedDB });
  const videoFile = { name: 'review.mp4', size: 1024, text: async () => '' };
  const jsonFile = {
    name: 'review-comments.json',
    text: async () => JSON.stringify({
      chapters: [{ id: 'scene', timestamp: 5, title: 'Scene', comment: 'Review #scene', tags: [] }],
    }),
  };
  const makeHandle = (file) => ({
    name: file.name,
    getFile: async () => file,
    isSameEntry: async (other) => other.name === file.name,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  });
  const videoHandle = makeHandle(videoFile);
  const sidecarHandle = makeHandle(jsonFile);
  context.window.showOpenFilePicker = async () => [videoHandle, sidecarHandle];

  await app.chooseVideoFile({ click() {} });

  assert.equal(app.state.currentVideoName, 'review.mp4');
  assert.equal(app.state.currentVideoHandle, videoHandle);
  assert.equal(app.state.chapters[0].comment, 'Review #scene');
  assert.equal(indexedDB.records.size, 1);
  assert.equal(els.recentProjectsList.children.length, 1);
  const projectCard = els.recentProjectsList.children[0];
  assert.equal(projectCard.children[0].dataset.projectId, 'recent-id');
  assert.match(projectCard.children[0].children[1].textContent, /review-comments\.json/);

  await app.openRecentProject('recent-id');
  assert.equal(app.state.currentVideoName, 'review.mp4');
  assert.equal(app.state.chapters[0].comment, 'Review #scene');
  assert.equal(els.recentProjectsList.children[0].children[0].children[1].textContent, 'Video and review-comments.json');
  assert.equal(indexedDB.records.size, 1);
});

test('selecting only a video does not open a second picker and saves a video-only recent project', async () => {
  const indexedDB = createIndexedDbMock();
  const { app, context } = createMediaContext({ indexedDB });
  const videoFile = { name: 'review.mp4', size: 1024, text: async () => '' };
  const videoHandle = {
    name: videoFile.name,
    getFile: async () => videoFile,
    isSameEntry: async (other) => other.name === videoFile.name,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  };
  let pickerCalls = 0;
  context.window.showOpenFilePicker = async () => {
    pickerCalls += 1;
    return [videoHandle];
  };

  await app.chooseVideoFile({ click() { throw new Error('Unexpected fallback picker'); } });

  assert.equal(pickerCalls, 1);
  assert.equal(app.state.currentVideoName, 'review.mp4');
  assert.equal(indexedDB.records.size, 1);
  assert.equal(indexedDB.records.get('recent-id').sidecarHandle, null);
});

test('importing JSON for a recent video saves it as the project sidecar for reopening', async () => {
  const indexedDB = createIndexedDbMock();
  const { app, context } = createMediaContext({ indexedDB });
  const videoFile = { name: 'review.mp4', size: 1024, text: async () => '' };
  const videoHandle = {
    name: videoFile.name,
    getFile: async () => videoFile,
    isSameEntry: async (other) => other.name === videoFile.name,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  };
  const sidecarFile = {
    name: 'review-comments.json',
    text: async () => JSON.stringify({
      chapters: [{ id: 'imported', timestamp: 5, title: 'Scene', comment: 'Imported comment', tags: [] }],
    }),
  };
  const sidecarHandle = {
    name: sidecarFile.name,
    getFile: async () => sidecarFile,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  };
  context.window.showOpenFilePicker = async () => [videoHandle];
  await app.chooseVideoFile({ click() { throw new Error('Unexpected fallback picker'); } });
  context.window.showOpenFilePicker = async () => [sidecarHandle];

  await app.chooseImportFile({ click() { throw new Error('Unexpected fallback import'); } });

  const project = indexedDB.records.get('recent-id');
  assert.equal(project.sidecarHandle, sidecarHandle);
  assert.equal(project.sidecarName, 'review-comments.json');
  await app.openRecentProject('recent-id');
  assert.equal(app.state.currentVideoName, 'review.mp4');
  assert.equal(app.state.chapters[0].comment, 'Imported comment');
});

test('a recent project is opened from its single landing-page list action', () => {
  assert.match(mainSource, /openRecentProject\(button\.dataset\.projectId/);
  assert.match(projectsSource, /await openRecentProjectFiles\(project/);
  assert.match(projectsSource, /loadLocalVideoFile\(video, project\.videoHandle\)/);
  assert.match(projectsSource, /handleImportFile\(sidecar, project\.sidecarName \?\? sidecar\.name\)/);
});

test('a recent project can be deleted without opening it', async () => {
  const indexedDB = createIndexedDbMock();
  const { app, els, context } = createMediaContext({ indexedDB });
  context.window.showOpenFilePicker = async () => [];
  indexedDB.records.set('recent-id', {
    id: 'recent-id',
    videoName: 'review.mp4',
    sidecarName: 'review.json',
    lastOpened: 1,
  });

  await app.renderRecentProjects();
  const card = els.recentProjectsList.children[0];
  assert.equal(card.children[0].dataset.projectId, 'recent-id');
  assert.equal(card.children[1].dataset.deleteProjectId, 'recent-id');
  assert.equal(card.children[1].textContent, 'Delete');
  assert.equal(card.children[1].attributes['aria-label'], 'Delete recent project review.mp4');

  await app.deleteRecentProject('recent-id');

  assert.equal(indexedDB.records.has('recent-id'), false);
  assert.match(els.recentProjectsList.innerHTML, /No recent projects yet/);
  assert.match(mainSource, /deleteRecentProject\(deleteButton\.dataset\.deleteProjectId/);
});

test('chapters are not restored from browser storage on app startup', () => {
  assert.doesNotMatch(chaptersSource, /localStorage/);
  assert.doesNotMatch(mainSource, /loadFromStorage/);
  assert.doesNotMatch(stateSource, /STORAGE_KEY/);
});
