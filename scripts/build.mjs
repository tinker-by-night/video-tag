import { readFile, rm, writeFile } from 'node:fs/promises';

const sourceHtmlPath = new URL('../src/index.html', import.meta.url);
const outputHtmlPath = new URL('../dist/index.html', import.meta.url);
const scriptPath = new URL('../dist/main.js', import.meta.url);
const stylesheetPath = new URL('../dist/tailwind.css', import.meta.url);
const html = await readFile(sourceHtmlPath, 'utf8');
const script = await readFile(scriptPath, 'utf8');
const stylesheet = await readFile(stylesheetPath, 'utf8');
const sourceScript = '<script src="../dist/main.js"></script>';
const sourceStylesheet =
  '<link rel="stylesheet" href="../dist/tailwind.css" />';

if (!html.includes(sourceScript) || !html.includes(sourceStylesheet)) {
  throw new Error(`Build asset marker not found in ${sourceHtmlPath.pathname}`);
}

const standaloneHtml = html
  .replace(sourceStylesheet, `<style>${stylesheet}</style>`)
  .replace(sourceScript, `<script>${script}</script>`);

await writeFile(outputHtmlPath, standaloneHtml);
await Promise.all([rm(scriptPath), rm(stylesheetPath)]);
