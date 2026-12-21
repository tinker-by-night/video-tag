# Loci

Loci is a private, local video chapter and tag reviewer. It displays the chapter markers and comments already present in a video or its matching JSON sidecar. The chapter comment editor changes comments on existing chapters; it does not create, edit, or delete chapter markers.

See [USER_STORIES.md](./USER_STORIES.md) for the supported user-story
manifest and priorities.

Choose a video that already has chapter markers. If a loaded video has none, Loci warns that chapter markers need to be added before loading it for review. The chapter comment editor is available when a chapter is selected; it edits comments on existing chapters without changing the markers.

While a chapter comment has unsaved edits, **Play through chapters** is temporarily unchecked and disabled so playback stays on that chapter. Saving the comment restores the setting that was active before editing.

## Build and package

The app is authored in TypeScript under `src/`. Install the build dependency and create the static distribution with:

```sh
npm install
npm run typecheck
npm test
npm run build
```

The build writes a single self-contained file, `dist/index.html`, with the app
script and generated Tailwind CSS embedded. Host it as a static HTTPS page; no
runtime installation, separate asset files, or external styling/font requests
are required. On iPhone, use the hosted page in Safari rather than opening the
downloaded HTML file, which iOS may display in a non-executable preview.

For a complete local quality check, run `npm run check`. This runs TypeScript
type checking, ESLint, Prettier validation, and the test suite. Running `npm test`
builds the app first so the bundle integration test always exercises current
sources. The responsive layout test uses Chrome's mobile emulation at common
phone viewport sizes; set `CHROME_PATH` if Chrome is not installed in a standard
location. This checks layout dimensions, not iPhone Safari behavior. Use
`npm run lint:fix` and `npm run format` to apply lint and formatting fixes.

## Releases

Publish a GitHub Release with a `v`-prefixed tag, such as `v0.1.0`. The release
workflow checks out that tag, runs the full quality check, builds the standalone
app, attaches it as `loci-v0.1.0.html`, and deploys the app to GitHub Pages.
Before the first release, set **Settings → Pages → Build and deployment →
Source** to **GitHub Actions**. The hosted app will be available at
`https://tinker-by-night.github.io/video-tag/`. If checks fail, neither the
Pages deployment nor release asset upload runs.

The TypeScript is split into `state.ts`, `tags.ts`, `chapters.ts`, `mp4-chapters.ts`, `projects.ts`, `media.ts`, and `main.ts`. `main.ts` lists the source dependencies with TypeScript reference directives; add new source files to that dependency chain rather than maintaining a separate compiler file list. Locally loaded MP4 files have their embedded QuickTime chapter tracks read on-device. The build bundles these into a single script so it remains compatible with browsers' `file://` restrictions on JavaScript modules.

## Chapter JSON sidecars

Chapter comments are loaded from and exported to a JSON sidecar named after the video: `review.mp4` uses `review.json`. When starting a project, select the video and its JSON together in the file picker; a single selected JSON can be paired even if its name differs. Selecting only a video opens it without prompting for another file; use Import to load a JSON file afterward. In browsers with local file access, importing while a video is open also saves the JSON handle with that recent project. After a comment is committed, Loci keeps a recovery copy in browser storage and automatically updates the selected JSON sidecar when write permission is granted. If no sidecar is selected or permission is declined, comments can still be recovered by reopening the same video in the same browser; export JSON for a portable copy.

Loci saves recent projects in IndexedDB. When the File System Access API is available, Loci retains the selected file handles and reopens the video and sidecar directly; the browser may ask for permission again. When files are selected through the standard file picker, Loci stores the selected video file and imported JSON in browser storage so recent projects reopen without another picker. On iPhone and iPad, it stores only project metadata and imported JSON; the video must be selected again. These local copies use browser storage quota and are never uploaded; deleting the recent project removes its stored copy.

The chapter parser tests include a compact fixture extracted from the first five chapter samples in the supplied Game 2 video; the full video is not included.

## iPhone and iPad

Loci works in Safari as a static web page; it does not need a server-side
component or an App Store app. Open the HTTPS-hosted page in Safari, save the
video and its JSON sidecar from their shared links into the Files app, choose
the video in Loci, then use **Import** to select the JSON. Google Drive sharing
pages are not direct video streams and cannot be loaded directly into the
player. Video and JSON are processed locally and are not uploaded.

Safari supports common H.264 MP4 and compatible MOV files. Recent Projects on
iPhone and iPad keep the project name and imported JSON, but not a copy of the
video; select the video again when reopening a recent project. Browser storage
may still be cleared by iOS, so export JSON for a portable backup.

The review view keeps chapter comments and tappable tag filters available
beside the inline player. Use **Full screen** for Safari's native full-screen
video view. Playback speed and **Play through matches** (off loops the current
chapter) remain in the player controls. Comment editing is tucked behind
**Edit comment**; save or cancel to return to review.
