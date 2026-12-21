import { copyFile, readFile, writeFile } from 'node:fs/promises';

const sourceHtmlPath = new URL('../src/index.html', import.meta.url);
const outputHtmlPath = new URL('../dist/index.html', import.meta.url);
const sourceCssPath = new URL('../src/styles.css', import.meta.url);
const outputCssPath = new URL('../dist/styles.css', import.meta.url);
const html = await readFile(sourceHtmlPath, 'utf8');
const script = await readFile(scriptPath, 'utf8');
const stylesheet = await readFile(stylesheetPath, 'utf8');
const sourceScript = '<script src="../dist/main.js"></script>';
const sourceStylesheet =
  '<link rel="stylesheet" href="../dist/tailwind.css" />';

if (!html.includes(sourceScript) || !html.includes(sourceStylesheet)) {
  throw new Error(`Build asset marker not found in ${sourceHtmlPath.pathname}`);
}

await writeFile(
  outputHtmlPath,
  html.replace(sourceScript, '<script src="./main.js"></script>'),
);
await copyFile(sourceCssPath, outputCssPath);
