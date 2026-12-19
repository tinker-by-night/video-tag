# ChapterVault

ChapterVault is a private, local video chapter and tag reviewer. It displays the chapter markers and comments already present in a video or its matching JSON sidecar. Author mode lets you edit comments on existing chapters; it does not create, edit, or delete chapter markers.

Choose a video that already has chapter markers. If a loaded video has none, ChapterVault warns that chapter markers need to be added before loading it for review. Use the Author and Review radio controls to edit existing chapter comments or review them.

While an Author-mode comment differs from its saved version, **Play through chapters** is temporarily unchecked and disabled so playback stays on that chapter. Saving or discarding the draft restores the setting that was active before editing.

## Build and package

The app is authored in TypeScript under `src/`. Install the build dependency and create the static distribution with:

```sh
npm install
npm run typecheck
npm test
npm run build
```

The build writes `dist/index.html` and a bundled classic script at `dist/main.js`. Open `dist/index.html` directly in a browser or ZIP the contents of `dist/` for distribution; no server or runtime installation is required. Tailwind CSS and fonts are loaded from their CDNs, so internet access is needed for those styling assets.

The TypeScript is split into `state.ts`, `tags.ts`, `chapters.ts`, `mp4-chapters.ts`, `media.ts`, and `main.ts`. Locally loaded MP4 files have their embedded QuickTime chapter tracks read on-device. The build bundles these into a single script so it remains compatible with browsers' `file://` restrictions on JavaScript modules.

## Chapter JSON sidecars

Chapter comments are loaded from and exported to a JSON sidecar named after the video: `review.mp4` uses `review.json`. When a video is opened, the app asks you to choose that matching JSON file; cancel the picker to continue without it. Browsers cannot search a local folder for sibling files automatically, so the file picker is used to locate the sidecar. Exporting while a video is loaded uses the same filename convention. Chapter data is not restored from browser storage, so a refresh starts with an empty chapter list.

To start from an existing sidecar, choose **Open Existing JSON** on the landing page and then select the video with the same basename. ChapterVault opens both files together and checks the filename pair.

The chapter parser tests include a compact fixture extracted from the first five chapter samples in the supplied Game 2 video; the full video is not included.
