import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const [appMarkup, styles] = await Promise.all([
  readFile(new URL('../src/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
]);

test('portrait phone layout keeps video, comment editor, and save action together', () => {
  assert.match(
    styles,
    /@media\s*\(max-width:\s*767px\)\s*and\s*\(orientation:\s*portrait\)/,
  );
  assert.match(styles, /#chapterSidebar\s*\{[^}]*max-height:\s*30dvh/);
  assert.match(appMarkup, /id="authorCommentEditor"[^>]*class="[^"]*flex-col/);
  const saveButton = appMarkup.match(
    /<button(?=[^>]*id="btnSaveComment")[^>]*>[\s\S]*?Save Comment[\s\S]*?<\/button>/,
  )?.[0];
  assert.ok(saveButton);
  assert.match(saveButton, /class="[^"]*\bshrink-0\b[^"]*"/);
  assert.doesNotMatch(saveButton, /class="[^"]*\bhidden\b/);
});

test('landscape phones show an immersive video and portrait restores the workspace', () => {
  assert.match(
    styles,
    /@media\s*\(max-width:\s*767px\)\s*and\s*\(orientation:\s*landscape\)\s*and\s*\(max-height:\s*500px\)/,
  );
  assert.match(
    styles,
    /#videoDropZone:has\(#videoPlayer:not\(\.hidden\)\)\s*\{[^}]*position:\s*fixed/,
  );
  assert.match(
    styles,
    /#videoDropZone:has\(#videoPlayer:not\(\.hidden\)\)\s*\{[^}]*inset:\s*0/,
  );
  assert.match(
    styles,
    /#videoDropZone:has\(#videoPlayer:not\(\.hidden\)\)\s*\{[^}]*height:\s*100dvh/,
  );
  assert.match(
    styles,
    /body:has\(#videoPlayer:not\(\.hidden\)\) #authorCommentEditor,\s*body:has\(#videoPlayer:not\(\.hidden\)\) #chapterSidebar\s*\{[^}]*display:\s*none/,
  );
});

test('the video uses native controls without a fullscreen button', () => {
  assert.match(appMarkup, /<video\b[^>]*\bcontrols\b[^>]*\bplaysinline\b/);
  assert.match(appMarkup, /controlslist="nofullscreen"/);
  assert.doesNotMatch(appMarkup, /<button\b[^>]*(?:fullscreen|full.?screen)/i);
});

test('the document loads custom styles from the external stylesheet', () => {
  assert.match(
    appMarkup,
    /<link rel="stylesheet" href="\.\/styles\.css"\s*\/>/,
  );
  assert.doesNotMatch(appMarkup, /<style>/);
});
