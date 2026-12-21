import { copyFile, readFile, writeFile } from 'node:fs/promises';

const sourceHtmlPath = new URL('../src/index.html', import.meta.url);
const outputHtmlPath = new URL('../dist/index.html', import.meta.url);
const sourceCssPath = new URL('../src/styles.css', import.meta.url);
const outputCssPath = new URL('../dist/styles.css', import.meta.url);
const html = await readFile(sourceHtmlPath, 'utf8');
const sourceScript = '<script src="../dist/main.js"></script>';

if (!html.includes(sourceScript)) {
  throw new Error(
    `Expected script reference not found in ${sourceHtmlPath.pathname}`,
  );
}

await writeFile(
  outputHtmlPath,
  html.replace(sourceScript, '<script src="./main.js"></script>'),
);
await copyFile(sourceCssPath, outputCssPath);
