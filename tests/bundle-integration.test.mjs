import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const builtHtml = await readFile(
  new URL('../dist/index.html', import.meta.url),
  'utf8',
);
const inlineScript = builtHtml.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(inlineScript, 'build should inline the application script');
const bundle = inlineScript[1];
const markup = await readFile(
  new URL('../src/index.html', import.meta.url),
  'utf8',
);

test('build emits one self-contained HTML file with inline app code and styles', async () => {
  const outputFiles = await readdir(new URL('../dist/', import.meta.url));

  assert.deepEqual(outputFiles, ['index.html']);
  assert.match(builtHtml, /<style>[\s\S]*\.bg-studio-950/);
  assert.doesNotMatch(builtHtml, /<(?:script|link)\b[^>]+(?:src|href)=/i);
  assert.doesNotMatch(builtHtml, /@import\s+url\(/i);
});

let hasTransientUserActivation = false;

class MockElement {
  constructor() {
    this.listeners = new Map();
    this.attributes = new Map();
    this.dataset = {};
    this.classNames = new Set();
    this.children = [];
    this._innerHTML = '';
    this._textContent = '';
    this.classList = {
      add: (...names) => names.forEach((name) => this.classNames.add(name)),
      remove: (...names) =>
        names.forEach((name) => this.classNames.delete(name)),
      contains: (name) => this.classNames.has(name),
      toggle: (name, force) => {
        const shouldAdd = force ?? !this.classNames.has(name);
        if (shouldAdd) this.classNames.add(name);
        else this.classNames.delete(name);
        return shouldAdd;
      },
    };
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  click() {
    if (!hasTransientUserActivation) return;
    this.clickCount = (this.clickCount ?? 0) + 1;
  }

  set innerHTML(value) {
    this._innerHTML = value;
    this.children = [];
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set textContent(value) {
    this._textContent = String(value);
    this._innerHTML = this._textContent
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  get textContent() {
    return this._textContent;
  }

  append(...children) {
    this.children.push(...children);
  }

  replaceChildren(...children) {
    this.children = children;
    this._innerHTML = '';
  }

  dispatch(type, properties = {}) {
    const event = {
      currentTarget: this,
      target: this,
      preventDefault() {},
      stopPropagation() {},
      ...properties,
    };
    hasTransientUserActivation = true;
    try {
      for (const listener of this.listeners.get(type) ?? []) listener(event);
    } finally {
      hasTransientUserActivation = false;
    }
    return event;
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  contains(node) {
    return node === this;
  }

  closest(selector) {
    if (
      selector === '[data-delete-project-id]' &&
      this.dataset.deleteProjectId !== undefined
    ) {
      return this;
    }
    if (
      selector === '[data-project-id]' &&
      this.dataset.projectId !== undefined
    ) {
      return this;
    }
    return null;
  }

  querySelectorAll() {
    return [];
  }

  focus() {}
}

class MockFile {
  constructor(parts, name, options) {
    this.name = name;
    this.type = options?.type ?? '';
    this.contents = parts.join('');
  }

  async text() {
    return this.contents;
  }
}

function createDocument() {
  const elements = new Map(
    Array.from(markup.matchAll(/\bid="([^"]+)"/g), ([, id]) => [
      id,
      new MockElement(),
    ]),
  );

  return {
    getElementById: (id) => elements.get(id) ?? null,
    addEventListener() {},
    createElement() {
      return new MockElement();
    },
    elements,
  };
}

function createIndexedDb(projectRecords) {
  const projects = new Map(
    projectRecords.map((project) => [project.id, project]),
  );
  const currentDatabase = {
    objectStoreNames: { contains: (name) => name === 'projects' },
    close() {},
    transaction() {
      const transaction = {};
      transaction.objectStore = () => ({
        getAll() {
          const request = {};
          queueMicrotask(() => {
            request.result = Array.from(projects.values());
            request.onsuccess?.();
            transaction.oncomplete?.();
          });
          return request;
        },
        delete(id) {
          queueMicrotask(() => {
            projects.delete(id);
            transaction.oncomplete?.();
          });
        },
        put(project) {
          queueMicrotask(() => {
            projects.set(project.id, project);
            transaction.oncomplete?.();
          });
        },
      });
      return transaction;
    },
  };
  const legacyDatabase = {
    objectStoreNames: { contains: () => false },
    close() {},
  };

  return {
    projects,
    open(name) {
      const request = {
        result:
          name === 'loci_recent_projects' ? currentDatabase : legacyDatabase,
      };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
}

async function waitFor(assertion, message) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (assertion()) return;
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.fail(message);
}

test('built bundle renders, opens, and deletes recent projects', async () => {
  const indexedDB = createIndexedDb([
    {
      id: 'recent-project',
      videoName: 'review.mp4',
      sidecarName: 'review.json',
      videoHandle: {
        name: 'review.mp4',
        isSameEntry: async () => true,
        queryPermission: async () => 'granted',
        requestPermission: async () => 'granted',
        getFile: async () => ({
          name: 'review.mp4',
          size: 1024,
          lastModified: 1,
        }),
      },
      sidecarHandle: null,
      lastOpened: 1,
    },
  ]);
  const document = createDocument();
  const window = {
    indexedDB,
    showOpenFilePicker() {},
    clearTimeout() {},
    setTimeout() {
      return 0;
    },
  };
  const context = {
    document,
    window,
    indexedDB,
    console,
    URL: {
      createObjectURL: () => 'blob:recent-project',
      revokeObjectURL() {},
    },
    readMp4Chapters: async () => [],
  };
  document.getElementById('videoPlayer').classList.add('hidden');
  vm.runInNewContext(bundle, context);

  const app = context.Loci;
  assert.ok(app);

  await new Promise((resolve) => setTimeout(resolve, 0));
  const projectsList = document.getElementById('recentProjectsList');
  assert.equal(projectsList.children.length, 1);
  const [projectCard] = projectsList.children;
  const [openButton, deleteButton] = projectCard.children;
  assert.equal(openButton.dataset.projectId, 'recent-project');
  assert.equal(openButton.children[0].textContent, 'review.mp4');
  assert.equal(openButton.children[1].textContent, 'Video and review.json');
  assert.equal(deleteButton.dataset.deleteProjectId, 'recent-project');
  assert.equal(deleteButton.textContent, 'Delete');

  projectsList.dispatch('click', { target: openButton });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.state.currentVideoName, 'review.mp4');

  projectsList.dispatch('click', { target: deleteButton });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(indexedDB.projects.has('recent-project'), false);
  assert.match(projectsList.innerHTML, /No recent projects yet/);

  const videoModal = document.getElementById('videoModal');
  videoModal.classList.add('hidden');
  document.getElementById('btnOpenVideoModal').dispatch('click');
  assert.equal(videoModal.classList.contains('hidden'), false);

  app.state.chapters = [
    {
      id: 'chapter-1',
      timestamp: 0,
      title: 'Opening',
      comment: '',
      tags: ['#topic'],
    },
  ];
  app.renderAll();
  document.getElementById('tagFilterBar').dispatch('click', {
    target: {
      closest(selector) {
        return selector === '[data-filter-tag]'
          ? { dataset: { filterTag: '#topic' } }
          : null;
      },
    },
  });

  assert.equal(app.state.selectedTags.has('#topic'), true);
});

test('mobile review keeps comment filtering available and editing intentional', async () => {
  const document = createDocument();
  const context = {
    document,
    window: {
      clearTimeout() {},
      setTimeout() {
        return 0;
      },
    },
    console,
    URL: {
      createObjectURL: () => 'blob:mobile-review',
      revokeObjectURL() {},
    },
    readMp4Chapters: async () => [],
  };
  vm.runInNewContext(bundle, context);

  const app = context.Loci;
  app.state.chapters = [
    {
      id: 'opening',
      timestamp: 0,
      title: 'Opening',
      comment: 'Check the frame #opening',
      tags: ['#opening'],
    },
    {
      id: 'closing',
      timestamp: 10,
      title: 'Closing',
      comment: 'Final note #closing',
      tags: ['#closing'],
    },
  ];
  app.state.activeChapterId = 'opening';
  app.renderAll();

  const chapterList = document.getElementById('chapterList');
  assert.match(chapterList.innerHTML, /Check the frame/);
  assert.match(chapterList.innerHTML, /data-inline-tag="#opening"/);
  chapterList.dispatch('click', {
    target: {
      closest(selector) {
        return selector === '[data-inline-tag]'
          ? { dataset: { inlineTag: '#opening' } }
          : null;
      },
    },
  });
  assert.equal(app.state.selectedTags.has('#opening'), true);
  assert.doesNotMatch(chapterList.innerHTML, /Final note/);

  const editor = document.getElementById('authorCommentEditor');
  document.getElementById('btnEditComment').dispatch('click');
  assert.equal(editor.classList.contains('mobile-edit-open'), true);
  document.getElementById('authorCommentInput').textContent =
    'Discard this draft';
  document.getElementById('btnCancelCommentEdit').dispatch('click');
  assert.equal(app.state.chapters[0].comment, 'Check the frame #opening');
  assert.equal(
    document.getElementById('authorCommentInput').textContent,
    'Check the frame #opening',
  );
  assert.equal(editor.classList.contains('mobile-edit-open'), false);

  document.getElementById('btnEditComment').dispatch('click');
  document.getElementById('authorCommentInput').textContent =
    'Updated note @reviewer';
  document.getElementById('btnSaveComment').dispatch('click');
  assert.equal(app.state.chapters[0].comment, 'Updated note @reviewer');
  assert.equal(editor.classList.contains('mobile-edit-open'), false);
  await new Promise((resolve) => setTimeout(resolve, 0));
});

test('importing a sidecar after choosing a video persists the project after reload', async () => {
  const indexedDB = createIndexedDb([]);
  const document = createDocument();
  const context = {
    document,
    window: {
      indexedDB,
      clearTimeout() {},
      setTimeout() {
        return 0;
      },
    },
    indexedDB,
    console,
    crypto: { randomUUID: () => 'fallback-project' },
    File: MockFile,
    localStorage: {
      getItem() {
        return null;
      },
      setItem() {},
    },
    URL: {
      createObjectURL: () => 'blob:chosen-video',
      revokeObjectURL() {},
    },
    readMp4Chapters: async () => [],
  };
  vm.runInNewContext(bundle, context);

  const videoFile = {
    name: 'review.mp4',
    size: 2048,
    lastModified: 123,
  };
  const sidecarFile = {
    name: 'review.json',
    text: async () =>
      JSON.stringify({
        chapters: [
          {
            id: 'opening',
            timestamp: 0,
            title: 'Opening',
            comment: 'Edited #opening',
            tags: ['#opening'],
          },
        ],
      }),
  };
  const videoInput = document.getElementById('videoFileInput');
  document.getElementById('btnPickLocalVideo').dispatch('click');
  assert.equal(videoInput.clickCount, 1);
  videoInput.files = [videoFile];
  videoInput.dispatch('change', { currentTarget: videoInput });
  await waitFor(
    () => indexedDB.projects.size === 1,
    'choosing a video should persist a video-only recent project',
  );

  const sidecarInput = document.getElementById('dataFileInput');
  document.getElementById('btnImportData').dispatch('click');
  assert.equal(sidecarInput.clickCount, 1);
  sidecarInput.files = [sidecarFile];
  sidecarInput.dispatch('change', { currentTarget: sidecarInput });
  await waitFor(
    () => Array.from(indexedDB.projects.values())[0]?.sidecarData !== undefined,
    'importing a sidecar should persist its contents to the recent project',
  );
  assert.equal(
    Array.from(indexedDB.projects.values())[0]?.videoFile?.name,
    'review.mp4',
    'the selected video must be stored for prompt-free reopen',
  );
  assert.equal(context.Loci.state.chapters[0].comment, 'Edited #opening');
  assert.equal(context.Loci.state.currentVideoFile?.name, 'review.mp4');
  assert.equal(indexedDB.projects.size, 1);

  const reloadedDocument = createDocument();
  const reloadedContext = {
    ...context,
    document: reloadedDocument,
    window: {
      indexedDB,
      clearTimeout() {},
      setTimeout() {
        return 0;
      },
    },
  };
  vm.runInNewContext(bundle, reloadedContext);
  await waitFor(
    () =>
      reloadedDocument.getElementById('recentProjectsList').children.length ===
      1,
    'recent project should render after page reload',
  );

  const reloadedList = reloadedDocument.getElementById('recentProjectsList');
  assert.equal(reloadedList.children.length, 1);
  assert.equal(
    reloadedList.children[0].children[0].children[0].textContent,
    'review.mp4',
  );
  assert.equal(
    reloadedList.children[0].children[0].children[1].textContent,
    'Video and review.json',
  );

  const projectButton = reloadedList.children[0].children[0];
  assert.equal(
    projectButton.dataset.projectId,
    indexedDB.projects.keys().next().value,
  );
  assert.equal(projectButton.dataset.requiresVideo, 'false');
  assert.equal(reloadedList.listeners.get('click')?.length, 1);
  assert.equal(projectButton.closest('[data-project-id]'), projectButton);
  reloadedList.dispatch('click', { target: projectButton });
  const reloadedVideoInput = reloadedDocument.getElementById('videoFileInput');
  assert.equal(
    reloadedVideoInput.clickCount ?? 0,
    0,
    'reopening a saved project must not request the video again',
  );
  await waitFor(
    () => reloadedContext.Loci.state.currentVideoName === 'review.mp4',
    'recent project should reopen its saved video',
  );

  assert.equal(reloadedContext.Loci.state.currentVideoName, 'review.mp4');
  assert.equal(
    reloadedContext.Loci.state.chapters[0].comment,
    'Edited #opening',
  );
});

test('opening a video, importing JSON separately, refreshing, and reopening uses both saved handles', async () => {
  const indexedDB = createIndexedDb([]);
  const sidecarContents = JSON.stringify({
    chapters: [
      {
        id: 'opening',
        timestamp: 0,
        title: 'Opening',
        comment: 'Edited #opening',
        tags: ['#opening'],
      },
    ],
  });
  const videoFile = {
    name: 'review.mp4',
    size: 2048,
    lastModified: 123,
  };
  const sidecarFile = {
    name: 'review.json',
    text: async () => sidecarContents,
  };
  const videoHandle = {
    name: videoFile.name,
    isSameEntry: async (other) => other === videoHandle,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    getFile: async () => videoFile,
  };
  const sidecarHandle = {
    name: sidecarFile.name,
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    getFile: async () => sidecarFile,
  };
  const pickerSelections = [[videoHandle], [sidecarHandle]];
  let pickerCalls = 0;
  const createContext = (document) => {
    const window = {
      indexedDB,
      clearTimeout() {},
      setTimeout() {
        return 0;
      },
      async showOpenFilePicker() {
        assert.equal(
          hasTransientUserActivation,
          true,
          'native file picker must open during a user action',
        );
        pickerCalls++;
        return pickerSelections.shift() ?? [];
      },
    };
    return {
      document,
      window,
      indexedDB,
      console,
      crypto: { randomUUID: () => 'handle-project' },
      File: MockFile,
      localStorage: {
        getItem() {
          return null;
        },
        setItem() {},
      },
      URL: {
        createObjectURL: () => 'blob:handle-project',
        revokeObjectURL() {},
      },
      readMp4Chapters: async () => [],
    };
  };

  const firstDocument = createDocument();
  const firstContext = createContext(firstDocument);
  vm.runInNewContext(bundle, firstContext);

  firstDocument.getElementById('btnPickLocalVideo').dispatch('click');
  await waitFor(
    () => firstContext.Loci.state.currentVideoName === 'review.mp4',
    'video picker should load the selected video',
  );
  firstDocument.getElementById('btnImportData').dispatch('click');
  await waitFor(
    () => firstContext.Loci.state.chapters[0]?.comment === 'Edited #opening',
    'separate JSON import should load the saved comments',
  );
  await waitFor(
    () =>
      indexedDB.projects.get('handle-project')?.sidecarHandle === sidecarHandle,
    'separately imported JSON handle should be saved with the video handle',
  );
  assert.equal(pickerCalls, 2);

  const reloadedDocument = createDocument();
  const reloadedContext = createContext(reloadedDocument);
  vm.runInNewContext(bundle, reloadedContext);
  await waitFor(
    () =>
      reloadedDocument.getElementById('recentProjectsList').children.length ===
      1,
    'saved project should be listed after refresh',
  );
  const recentButton =
    reloadedDocument.getElementById('recentProjectsList').children[0]
      .children[0];
  assert.equal(recentButton.dataset.requiresVideo, 'false');

  reloadedDocument
    .getElementById('recentProjectsList')
    .dispatch('click', { target: recentButton });
  await waitFor(
    () =>
      reloadedContext.Loci.state.currentVideoName === 'review.mp4' &&
      reloadedContext.Loci.state.chapters[0]?.comment === 'Edited #opening',
    'recent project should reopen both files after refresh',
  );

  assert.equal(pickerCalls, 2, 'reopening must not show another file picker');
});
