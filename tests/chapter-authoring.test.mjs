import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const tagsSource = await readFile(new URL('../src/tags.ts', import.meta.url), 'utf8');
const chaptersSource = await readFile(new URL('../src/chapters.ts', import.meta.url), 'utf8');
const appMarkup = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
const context = {
  ChapterVault: {
    state: {
      chapters: [
        { id: 'ch-1', timestamp: 12, title: 'Opening', comment: 'Old note', tags: [] },
        { id: 'ch-2', timestamp: 38, title: 'Finale', comment: 'Keep this', tags: [] },
      ],
      selectedTags: new Set(),
    },
  },
  document: {
    createElement: () => ({
      set textContent(value) {
        this.innerHTML = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
      },
    }),
  },
};

for (const source of [tagsSource, chaptersSource]) {
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
  }).outputText;
  vm.runInNewContext(compiled, context);
  context.state = context.ChapterVault.state;
  context.extractTags = context.ChapterVault.extractTags;
  context.getTagSuggestions = context.ChapterVault.getTagSuggestions;
}

test('typing a tag prefix suggests matching tags already used in chapter comments', () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(context.getTagSuggestions(
      'Check #cam before @sam',
      10,
      ['#camera', '#wide-shot', '@sarah', '/review', '#CAMERA'],
    ))),
    {
      start: 6,
      end: 10,
      suggestions: ['#camera'],
    },
  );
});

test('saving comments updates the selected chapter without changing its chapter metadata', () => {
  const { state, updateChapterComment } = context.ChapterVault;

  assert.equal(updateChapterComment('ch-1', 'Keep the wide shot #camera @sam /review'), true);

  assert.deepEqual(
    JSON.parse(JSON.stringify(state.chapters)),
    [
      {
        id: 'ch-1',
        timestamp: 12,
        title: 'Opening',
        comment: 'Keep the wide shot #camera @sam /review',
        tags: ['#camera', '@sam', '/review'],
      },
      { id: 'ch-2', timestamp: 38, title: 'Finale', comment: 'Keep this', tags: [] },
    ],
  );
  assert.equal(updateChapterComment('missing', 'No chapter'), false);
});

test('the chapter comment editor shares the video column and the chapter list stays in the side panel', () => {
  const authorFormPosition = appMarkup.indexOf('id="authorFormContainer"');
  const sectionEndPosition = appMarkup.indexOf('</section>', appMarkup.indexOf('id="videoDropZone"'));
  const asidePosition = appMarkup.indexOf('<aside');
  const chapterListPosition = appMarkup.indexOf('id="chapterList"');

  assert.ok(authorFormPosition > 0 && authorFormPosition < sectionEndPosition);
  assert.ok(chapterListPosition > asidePosition);
  assert.match(appMarkup, /id="chapterMetadataFields"/);
  assert.match(appMarkup, /md:flex-row/);
  assert.match(appMarkup, /id="tagSuggestions"/);
  assert.equal((appMarkup.match(/<textarea\b/g) || []).length, 1);
  assert.doesNotMatch(appMarkup, /id="inputTags"|Extra tags/);
});

test('a loaded video exposes Authoring mode and a save-comments editor', () => {
  assert.match(appMarkup, /id="btnToggleMode"[^>]*>\s*Authoring\s*</);
  assert.match(appMarkup, /id="btnSaveChapter"[^>]*>\s*Add Chapter\s*</);
  assert.match(appMarkup, /id="btnCancelEdit"/);
  assert.match(appMarkup, /id="authorFormContainer" class="hidden/);
});
