import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const bundle = await readFile(
  new URL('../dist/main.js', import.meta.url),
  'utf8',
);
const markup = await readFile(
  new URL('../src/index.html', import.meta.url),
  'utf8',
);

class MockElement {
  constructor() {
    this.listeners = new Map();
    this.attributes = new Map();
    this.dataset = {};
    this.classNames = new Set();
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

  dispatch(type, properties = {}) {
    const event = {
      currentTarget: this,
      target: this,
      preventDefault() {},
      stopPropagation() {},
      ...properties,
    };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  contains(node) {
    return node === this;
  }

  querySelectorAll() {
    return [];
  }

  focus() {}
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
      let text = '';
      return {
        set textContent(value) {
          text = String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;');
        },
        get innerHTML() {
          return text;
        },
      };
    },
    elements,
  };
}

test('built bundle starts and wires chapter tag filtering', () => {
  const document = createDocument();
  const window = {};
  const context = { document, window, console };
  vm.runInNewContext(bundle, context);

  const app = context.Loci;
  assert.ok(app);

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
