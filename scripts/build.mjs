import { readFile, rm, writeFile } from 'node:fs/promises';

const sourceHtmlPath = new URL('../src/index.html', import.meta.url);
const outputHtmlPath = new URL('../dist/index.html', import.meta.url);
const tailwindStylesheetPath = new URL('../dist/tailwind.css', import.meta.url);
const outputStylesheetPath = new URL('../dist/styles.css', import.meta.url);
const customStylesheetPath = new URL('../src/styles.css', import.meta.url);
const sourceMainScriptPath = new URL('../src/main.ts', import.meta.url);
const html = await readFile(sourceHtmlPath, 'utf8');
const sourceMainScript = await readFile(sourceMainScriptPath, 'utf8');
const tailwindStylesheet = await readFile(tailwindStylesheetPath, 'utf8');
const customStylesheet = await readFile(customStylesheetPath, 'utf8');
const scriptReferences = Array.from(
  sourceMainScript.matchAll(/<reference path="\.\/([^"]+\.ts)" \/>/g),
  ([, path]) => path,
);
const compiledScriptPaths = [
  ...scriptReferences.map(
    (path) =>
      new URL(`../dist/${path.replace(/\.ts$/, '.js')}`, import.meta.url),
  ),
  new URL('../dist/main.js', import.meta.url),
];
const script = (
  await Promise.all(compiledScriptPaths.map((path) => readFile(path, 'utf8')))
).join('\n');
const sourceTailwindStylesheet =
  '<link rel="stylesheet" href="../dist/tailwind.css" />';
const sourceCustomStylesheet = '<link rel="stylesheet" href="./styles.css" />';
const sourceScript = '<script src="../dist/main.js"></script>';
const requiredMarkers = [
  sourceTailwindStylesheet,
  sourceCustomStylesheet,
  sourceScript,
];

if (scriptReferences.length === 0) {
  throw new Error(
    `No TypeScript source references found in ${sourceMainScriptPath.pathname}`,
  );
}

for (const marker of requiredMarkers) {
  if (!html.includes(marker)) {
    throw new Error(
      `Expected build asset reference not found in ${sourceHtmlPath.pathname}: ${marker}`,
    );
  }
}

const standaloneHtml = html
  .replace(sourceTailwindStylesheet, `<style>${tailwindStylesheet}</style>`)
  .replace(sourceCustomStylesheet, `<style>${customStylesheet}</style>`)
  .replace(sourceScript, `<script>${script}</script>`);

await writeFile(outputHtmlPath, standaloneHtml);
await Promise.all([
  ...compiledScriptPaths.map((path) => rm(path)),
  rm(tailwindStylesheetPath),
  rm(outputStylesheetPath, { force: true }),
]);
