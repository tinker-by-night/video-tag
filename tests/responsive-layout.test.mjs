import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const chromePath =
  process.env.CHROME_PATH ??
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome-stable',
  ].find(existsSync);

const viewports = [
  { width: 320, height: 568, name: 'compact portrait' },
  { width: 375, height: 667, name: 'small portrait' },
  { width: 390, height: 844, name: 'standard portrait' },
  { width: 430, height: 932, name: 'large portrait' },
  { width: 568, height: 320, name: 'compact landscape' },
  { width: 667, height: 375, name: 'small landscape' },
  { width: 844, height: 390, name: 'standard landscape' },
  { width: 932, height: 430, name: 'large landscape' },
];

test(
  'review layout fits common phone viewport sizes without horizontal overflow',
  {
    skip: chromePath ? false : 'Set CHROME_PATH to run browser viewport tests',
  },
  async () => {
    const browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: ['--no-sandbox'],
    });

    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await page.goto(new URL('../dist/index.html', import.meta.url).href);
      await page.evaluate(() => {
        const { document, Loci: app } = globalThis.window;
        app.state.currentVideoUrl = 'blob:viewport-test';
        app.state.chapters = [
          {
            id: 'opening',
            timestamp: 0,
            title: 'Opening chapter',
            comment: 'Review the opening frame #camera @operator /pan',
            tags: ['#camera', '@operator', '/pan'],
          },
          {
            id: 'closing',
            timestamp: 10,
            title: 'Closing chapter',
            comment: 'Check the final frame #camera',
            tags: ['#camera'],
          },
        ];
        app.state.activeChapterId = 'opening';
        app.renderAll();

        for (const id of ['videoPlayer', 'videoUtilityBar', 'chapterSidebar']) {
          document.getElementById(id).classList.remove('hidden');
        }
        document.getElementById('videoEmptyState').classList.add('hidden');
      });

      for (const viewport of viewports) {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });

        const layout = await page.evaluate(() => {
          const { document, innerHeight, innerWidth } = globalThis.window;
          const ids = [
            'videoDropZone',
            'videoUtilityBar',
            'chapterSidebar',
            'searchInput',
            'videoPlayer',
          ];
          const elements = Object.fromEntries(
            ids.map((id) => {
              const element = document.getElementById(id);
              const rect = element.getBoundingClientRect();
              return [
                id,
                {
                  left: rect.left,
                  right: rect.right,
                  width: rect.width,
                  height: rect.height,
                  visible: rect.width > 0 && rect.height > 0,
                },
              ];
            }),
          );
          return {
            viewportWidth: document.documentElement.clientWidth,
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            immersiveLandscape:
              innerWidth <= 767 &&
              innerWidth > innerHeight &&
              innerHeight <= 500,
            elements,
          };
        });

        assert.ok(
          layout.viewportWidth === viewport.width,
          `${viewport.name}: browser viewport is ${layout.viewportWidth}px wide instead of ${viewport.width}px`,
        );
        assert.ok(
          layout.documentWidth <= viewport.width,
          `${viewport.name}: document overflows horizontally (${layout.documentWidth}px > ${viewport.width}px)`,
        );
        assert.ok(
          layout.bodyWidth <= viewport.width,
          `${viewport.name}: body overflows horizontally (${layout.bodyWidth}px > ${viewport.width}px)`,
        );
        const expectedVisibleIds = layout.immersiveLandscape
          ? ['videoDropZone', 'videoPlayer']
          : Object.keys(layout.elements);
        for (const id of expectedVisibleIds) {
          const rect = layout.elements[id];
          assert.ok(rect.visible, `${viewport.name}: #${id} is not visible`);
          assert.ok(
            rect.left >= 0 && rect.right <= viewport.width,
            `${viewport.name}: #${id} extends outside the viewport (${rect.left}px–${rect.right}px)`,
          );
        }
        if (layout.immersiveLandscape) {
          for (const id of [
            'videoUtilityBar',
            'chapterSidebar',
            'searchInput',
          ]) {
            assert.equal(
              layout.elements[id].visible,
              false,
              `${viewport.name}: #${id} should be hidden in immersive landscape`,
            );
          }
          const stage = layout.elements.videoDropZone;
          assert.ok(
            stage.height >= viewport.height - 1,
            `${viewport.name}: video stage should fill the landscape viewport`,
          );
        }
      }
      await context.close();
    } finally {
      await browser.close();
    }
  },
);
