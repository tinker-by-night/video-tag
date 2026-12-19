import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const mediaSource = await readFile(
  new URL('../src/media.ts', import.meta.url),
  'utf8',
);
const tagsSource = await readFile(
  new URL('../src/tags.ts', import.meta.url),
  'utf8',
);
const chaptersSource = await readFile(
  new URL('../src/chapters.ts', import.meta.url),
  'utf8',
);
const projectsSource = await readFile(
  new URL('../src/projects.ts', import.meta.url),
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

function createMediaContext({
  indexedDB,
  storage = new Map(),
  navigator = { userAgent: '', platform: '', maxTouchPoints: 0 },
} = {}) {
  const hiddenStates = new Map();
  const createdUrls = new Map();
  const anchors = [];
  const workspaceElement = (name) => ({
    classList: {
      add(token) {
        hiddenStates.set(name, token);
      },
      remove(_token) {
        hiddenStates.delete(name);
      },
    },
  });
  const clickedVideoInput = {
    clickCount: 0,
    click() {
      this.clickCount += 1;
    },
  };
  const state = {
    chapters: [
      {
        id: 'old',
        timestamp: 0,
        title: 'Old video',
        comment: 'Stale comment',
        tags: [],
      },
    ],
    selectedTags: new Set(['#old']),
    searchQuery: 'stale',
    activeChapterId: 'old',
    currentVideoUrl: null,
    currentVideoName: null,
    currentVideoHandle: null,
    currentSidecarHandle: null,
    currentVideoStorageKey: null,
    recoveredChapters: null,
  };
  const els = {
    videoFileInput: clickedVideoInput,
    btnFullscreen: workspaceElement('fullscreen'),
    videoHeaderActions: workspaceElement('header'),
    videoUtilityBar: workspaceElement('utility'),
    chapterSidebar: workspaceElement('sidebar'),
    videoPlayer: { src: '', classList: { remove() {} } },
    videoEmptyState: { classList: { add() {} } },
    loadedVideoName: { textContent: '' },
    videoModal: { classList: { add() {} } },
    recentProjectsList: {
      children: [],
      replaceChildren(...children) {
        this.children = children;
      },
      innerHTML: '',
    },
  };
  const window = { navigator };
  if (indexedDB) window.indexedDB = indexedDB;
  const context = {
    Loci: { state, els },
    state,
    els,
    window,
    indexedDB,
    localStorage: {
      getItem(key) {
        return storage.get(key) ?? null;
      },
      setItem(key, value) {
        storage.set(key, value);
      },
    },
    crypto: { randomUUID: () => 'recent-id' },
    DOMException,
    Blob,
    document: {
      body: {
        appendChild(element) {
          anchors.push(element);
        },
      },
      createElement: (tagName) => ({
        tagName,
        dataset: {},
        append(...children) {
          this.children = children;
        },
        setAttribute(name, value) {
          this.attributes ??= {};
          this.attributes[name] = value;
        },
        click() {
          this.clicked = true;
        },
        remove() {
          this.removed = true;
        },
      }),
    },
    URL: {
      createObjectURL: (blob) => {
        const url = `blob:created-${createdUrls.size + 1}`;
        createdUrls.set(url, blob);
        return url;
      },
      revokeObjectURL() {},
    },
    readMp4Chapters: async () => [],
    showToast() {},
    renderAll() {},
    console,
  };
  for (const source of [
    tagsSource,
    chaptersSource,
    projectsSource,
    mediaSource,
  ]) {
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.None,
      },
    }).outputText;
    vm.runInNewContext(compiled, context);
  }
  context.parseTimestamp = context.Loci.parseTimestamp;
  context.extractTags = context.Loci.extractTags;
  for (const name of [
    'rememberRecentProject',
    'rememberFileProject',
    'deleteRecentProject',
    'chooseImportFile',
    'openRecentProject',
    'openRecentProjectFiles',
    'getSidecarFilename',
    'loadLocalVideoFile',
    'handleVideoDrop',
    'handleImportFile',
    'exportJson',
  ]) {
    context[name] = context.Loci[name];
  }
  return {
    app: context.Loci,
    els,
    hiddenStates,
    context,
    createdUrls,
    anchors,
  };
}

function createIndexedDbMock() {
  const records = new Map();
  const databases = new Map();
  function getDatabase(name) {
    if (!databases.has(name)) {
      const storeNames = new Set();
      const database = {
        objectStoreNames: {
          contains: (storeName) => storeNames.has(storeName),
        },
        createObjectStore(storeName) {
          storeNames.add(storeName);
        },
        close() {},
        transaction(storeName) {
          assert.equal(storeName, 'projects');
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
      databases.set(name, { database, storeNames });
    }
    return databases.get(name);
  }

  return {
    records,
    open(name, version) {
      const request = {};
      queueMicrotask(() => {
        const { database, storeNames } = getDatabase(name);
        request.result = database;
        if (version > 0 && storeNames.size === 0) request.onupgradeneeded?.();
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

test('opening a video loads its embedded chapters and keeps existing imported chapters', async () => {
  const { app, context } = createMediaContext();
  const embedded = [
    { id: 'embedded-1', timestamp: 0, title: 'Opening', comment: '', tags: [] },
    { id: 'embedded-2', timestamp: 12, title: 'Finale', comment: '', tags: [] },
  ];
  const pendingReads = [];
  context.readMp4Chapters = () =>
    new Promise((resolve) => pendingReads.push(resolve));
  app.loadLocalVideoFile({ name: 'review.mp4', size: 1024 });
  pendingReads[0](embedded);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(
    Array.from(app.state.chapters, ({ title }) => title),
    ['Opening', 'Finale'],
  );
  assert.equal(app.state.activeChapterId, 'embedded-1');

  const imported = [
    { id: 'sidecar', timestamp: 4, title: 'Imported', comment: '', tags: [] },
  ];
  app.loadLocalVideoFile({ name: 'another.mp4', size: 1024 });
  app.state.chapters = imported;
  pendingReads[1](embedded);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(
    Array.from(app.state.chapters, ({ id }) => id),
    ['sidecar'],
  );
});

test('drag and drop opens video files and ignores non-video files', () => {
  const { app } = createMediaContext();
  assert.match(
    mainSource,
    /addEventListener\('drop', \(e\) => \{\s*handleVideoDrop\(e\.dataTransfer\?\.files\?\.\[0\]\);/,
  );
  app.handleVideoDrop({ name: 'review.mp4', type: 'video/mp4' });
  assert.equal(app.state.currentVideoName, 'review.mp4');

  app.handleVideoDrop({ name: 'notes.json', type: 'application/json' });
  assert.equal(app.state.currentVideoName, 'review.mp4');
  app.handleVideoDrop(undefined);
  assert.equal(app.state.currentVideoName, 'review.mp4');
});

test('landing page hides video-only controls and keeps only video-opening actions', () => {
  assert.match(appMarkup, /id="videoHeaderActions"[^>]*class="hidden/);
  assert.match(appMarkup, /id="videoUtilityBar"[^>]*class="hidden/);
  assert.doesNotMatch(appMarkup, /id="activeChapterPanel"/);
  assert.match(appMarkup, /id="chapterSidebar"[^>]*class="hidden/);
  assert.match(appMarkup, /id="btnPickLocalVideo"/);
  assert.match(appMarkup, /id="recentProjectsList"/);
  assert.doesNotMatch(
    appMarkup,
    /id="btnOpenExistingJson"|id="projectFileInput"|id="btnLandingOpenUrl"/,
  );
  assert.doesNotMatch(appMarkup, /Use a Video Link|Open Existing JSON/);
  assert.match(appMarkup, /Choose a video that already has chapter markers/);
  assert.match(appMarkup, /id="chapterWarning"[^>]*role="alert"/);
});

test('a separately chosen sidecar must match the video filename convention', async () => {
  const { app } = createMediaContext();
  const json = JSON.stringify({
    chapters: [
      {
        id: 'matching',
        timestamp: 12,
        title: 'Scene',
        comment: 'Keep this #scene @John',
        tags: ['@John'],
      },
    ],
  });

  const jsonFile = (name) => ({ name, text: async () => json });

  await app.handleImportFile(jsonFile('other.json'), 'review.cut.json');
  assert.deepEqual(
    Array.from(app.state.chapters, ({ id }) => id),
    ['old'],
  );

  await app.handleImportFile(jsonFile('review.cut.json'), 'review.cut.json');
  assert.deepEqual(JSON.parse(JSON.stringify(app.state.chapters)), [
    {
      id: 'matching',
      timestamp: 12,
      title: 'Scene',
      comment: 'Keep this #scene @John',
      tags: ['@John', '#scene'],
    },
  ]);
  assert.equal(app.state.activeChapterId, 'matching');
});

test('invalid JSON leaves the current chapters unchanged and reports the import error', async () => {
  const messages = [];
  const { app, context } = createMediaContext();
  context.showToast = (message) => messages.push(message);
  const before = JSON.stringify(app.state.chapters);

  const imported = await app.handleImportFile({
    name: 'review.json',
    text: async () => '{not json',
  });

  assert.equal(imported, false);
  assert.equal(JSON.stringify(app.state.chapters), before);
  assert.match(messages.at(-1), /Import error/);
});

test('export writes a versioned sidecar using the video filename convention', async () => {
  const { app, createdUrls, anchors } = createMediaContext();
  app.state.currentVideoName = 'review.cut.mp4';
  app.state.chapters = [
    {
      id: 'opening',
      timestamp: 0,
      title: 'Opening',
      comment: 'Look #wide @coach /repeat',
      tags: ['#wide', '@coach', '/repeat'],
    },
  ];

  app.exportJson();

  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].download, 'review.cut.json');
  assert.equal(anchors[0].clicked, true);
  assert.equal(anchors[0].removed, true);
  const blob = createdUrls.get(anchors[0].href);
  assert.equal(blob.type, 'application/json');
  const payload = JSON.parse(await blob.text());
  assert.equal(payload.app, 'Loci');
  assert.equal(payload.version, 1);
  assert.match(payload.exportedAt, /^\d{4}-\d\d-\d\dT/);
  assert.deepEqual(payload.chapters, app.state.chapters);
  const roundTripSucceeded = await app.handleImportFile(
    {
      name: anchors[0].download,
      text: () => blob.text(),
    },
    'review.cut.json',
  );
  assert.equal(roundTripSucceeded, true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.state.chapters)),
    JSON.parse(JSON.stringify(payload.chapters)),
  );

  app.state.currentVideoName = null;
  app.exportJson();
  assert.equal(anchors[1].download, 'chapters.json');
});

test('opening a recent project restores both files after permission is granted', async () => {
  const { app } = createMediaContext();
  const openedFiles = [];
  const makeHandle = (name, content) => {
    let permissionRequests = 0;
    return {
      name,
      get permissionRequests() {
        return permissionRequests;
      },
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

test('opening a recent project does not proceed when file permission is denied', async () => {
  const { app } = createMediaContext();
  let opened = false;
  const project = {
    videoHandle: {
      name: 'review.mp4',
      queryPermission: async () => 'prompt',
      requestPermission: async () => 'denied',
    },
    sidecarHandle: null,
  };

  await assert.rejects(
    app.openRecentProjectFiles(project, async () => {
      opened = true;
    }),
    /Permission to open review\.mp4 was not granted/,
  );
  assert.equal(opened, false);
});

test('selecting a video and JSON together saves and reopens their chapters as a recent project', async () => {
  const indexedDB = createIndexedDbMock();
  const { app, els, context } = createMediaContext({ indexedDB });
  const videoFile = { name: 'review.mp4', size: 1024, text: async () => '' };
  const jsonFile = {
    name: 'review-comments.json',
    text: async () =>
      JSON.stringify({
        chapters: [
          {
            id: 'scene',
            timestamp: 5,
            title: 'Scene',
            comment: 'Review #scene',
            tags: [],
          },
        ],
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
  assert.match(
    projectCard.children[0].children[1].textContent,
    /review-comments\.json/,
  );

  await app.openRecentProject('recent-id');
  assert.equal(app.state.currentVideoName, 'review.mp4');
  assert.equal(app.state.chapters[0].comment, 'Review #scene');
  assert.equal(
    els.recentProjectsList.children[0].children[0].children[1].textContent,
    'Video and review-comments.json',
  );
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

  await app.chooseVideoFile({
    click() {
      throw new Error('Unexpected fallback picker');
    },
  });

  assert.equal(pickerCalls, 1);
  assert.equal(app.state.currentVideoName, 'review.mp4');
  assert.equal(indexedDB.records.size, 1);
  assert.equal(indexedDB.records.get('recent-id').sidecarHandle, null);
});

test('iPhone recent projects retain JSON metadata without storing the video', async () => {
  const indexedDB = createIndexedDbMock();
  const { app, els } = createMediaContext({
    indexedDB,
    navigator: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
    },
  });
  const videoFile = {
    name: 'review.mp4',
    size: 1024 * 1024 * 500,
    lastModified: 1,
  };
  const sidecarFile = {
    name: 'review.json',
    text: async () => '{"chapters":[]}',
  };

  await app.rememberFileProject(videoFile, sidecarFile);
  await app.renderRecentProjects();

  const project = indexedDB.records.get('recent-id');
  assert.equal(project.videoFile, undefined);
  assert.equal(project.videoSize, videoFile.size);
  assert.equal(project.sidecarData, '{"chapters":[]}');
  assert.equal(
    els.recentProjectsList.children[0].children[0].dataset.requiresVideo,
    'true',
  );
  assert.equal(
    els.recentProjectsList.children[0].children[0].children[1].textContent,
    'Select video to reopen · review.json',
  );
});

test('iPhone setup instructions explain the Files workflow and direct-link limits', () => {
  assert.match(appMarkup, /id="iphoneFileInstructions"/);
  assert.match(appMarkup, /save the video and JSON from their shared links/);
  assert.match(appMarkup, /Shared Drive links cannot be played directly/);
  assert.match(appMarkup, /H\.264 MP4 or a\s+compatible MOV/);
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
    text: async () =>
      JSON.stringify({
        chapters: [
          {
            id: 'imported',
            timestamp: 5,
            title: 'Scene',
            comment: 'Imported comment',
            tags: [],
          },
        ],
      }),
  };
  const sidecarHandle = {
    name: sidecarFile.name,
    getFile: async () => sidecarFile,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  };
  context.window.showOpenFilePicker = async () => [videoHandle];
  await app.chooseVideoFile({
    click() {
      throw new Error('Unexpected fallback picker');
    },
  });
  context.window.showOpenFilePicker = async () => [sidecarHandle];

  await app.chooseImportFile({
    click() {
      throw new Error('Unexpected fallback import');
    },
  });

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
  assert.match(
    projectsSource,
    /loadLocalVideoFile\(video,\s*project\.videoHandle,\s*project\.sidecarHandle\)/,
  );
  assert.match(projectsSource, /handleImportFile\(/);
  assert.match(projectsSource, /project\.sidecarName\s*\?\?\s*sidecar\.name/);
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
  assert.equal(
    card.children[1].attributes['aria-label'],
    'Delete recent project review.mp4',
  );

  await app.deleteRecentProject('recent-id');

  assert.equal(indexedDB.records.has('recent-id'), false);
  assert.match(els.recentProjectsList.innerHTML, /No recent projects yet/);
  assert.match(
    mainSource,
    /deleteRecentProject\(\s*deleteButton\.dataset\.deleteProjectId/,
  );
});

test('committed comments are recovered when the same video is reopened', async () => {
  const storage = new Map();
  const first = createMediaContext({ storage });
  first.app.loadLocalVideoFile({
    name: 'review.mp4',
    size: 1024,
    lastModified: 123,
  });
  first.app.state.chapters = [
    {
      id: 'opening',
      timestamp: 0,
      title: 'Opening',
      comment: 'Recovered comment',
      tags: ['#opening'],
    },
  ];

  const result = await first.app.persistCommittedComments();
  assert.equal(result.recovered, true);

  const second = createMediaContext({ storage });
  second.app.loadLocalVideoFile({
    name: 'review.mp4',
    size: 1024,
    lastModified: 123,
  });
  assert.equal(second.app.state.chapters[0].comment, 'Recovered comment');
});

test('committing comments writes the selected sidecar after permission is granted', async () => {
  const { app } = createMediaContext();
  const writes = [];
  app.state.chapters = [
    {
      id: 'opening',
      timestamp: 0,
      title: 'Opening',
      comment: 'Saved comment',
      tags: [],
    },
  ];
  app.state.currentSidecarHandle = {
    name: 'review.json',
    async requestPermission() {
      return 'granted';
    },
    async createWritable() {
      return {
        async write(contents) {
          writes.push(JSON.parse(contents));
        },
        async close() {},
      };
    },
  };

  const result = await app.persistCommittedComments();
  assert.equal(result.exported, true);
  assert.equal(writes[0].chapters[0].comment, 'Saved comment');
});
