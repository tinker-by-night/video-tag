# Loci User Story Manifest

This manifest records the user-facing stories currently supported by Loci and
their product priorities. Stories describe existing behavior; they do not
promise that every workflow is fully covered by regression tests.

## Priority definitions

- **Must have** — The app cannot be used without this capability.
- **Important** — Key use cases are blocked or less valuable without it.
- **Nice to have** — This makes the experience better.
- **Fluff** — Not important; consider removing it.

## Stories

| ID    | User story                                                                                                                                                                                                                                         | Priority         |                                                                                                             Regression coverage baseline |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------: |
| US-01 | As a reviewer, I want to open a local video and view its embedded chapter markers, so I can review chaptered footage privately. If the video has no chapters, the app should tell me.                                                              | **Must have**    |                                                  Strong — parser fixture, async chapter loading, and no-chapter warning regressions pass |
| US-02 | As a reviewer, I want to import chapter comments from a JSON sidecar and export my changes to JSON, so the review data can be loaded and shared separately from the video.                                                                         | **Must have**    |                                  Strong — filename matching, invalid input, export format, and import/export round trip regressions pass |
| US-03 | As a reviewer, I want to add and save comments on existing chapters using `#`, `@`, and `/` tags without changing chapter markers, and edit only when I choose to.                                                                                 | **Must have**    |                                Strong — save, tag extraction, unchanged markers, draft, explicit edit, cancel, and save regressions pass |
| US-04 | As a reviewer, I want to navigate between chapters and choose whether playback loops, continues, or skips chapters excluded by filters, so I can review relevant footage efficiently.                                                              | **Important**    |                                                Strong — chapter transitions, navigation, looping, and filtered playback regressions pass |
| US-05 | As a reviewer, I want to search chapters and filter by tags using ANY or ALL matching, so I can find relevant moments.                                                                                                                             | **Important**    |                                            Strong — case-insensitive search, ANY/ALL tag matching, and clearing filters regressions pass |
| US-06 | As a returning reviewer, I want to reopen a recent project with its video and JSON sidecar without browsing for either again.                                                                                                                      | **Important**    |                    Strong — paired/video-only projects, separate sidecar import, refresh, handle and stored-file reopen regressions pass |
| US-07 | As a reviewer, I want to remove a project from Recent Projects without opening it, so I can keep that list useful.                                                                                                                                 | **Nice to have** |                                                       Strong — removal from IndexedDB and refreshed recent-project list regressions pass |
| US-08 | As a reviewer writing a comment, I want suggestions for existing tags, so I can reuse tags consistently.                                                                                                                                           | **Nice to have** |                                            Strong — token matching, deduplication, replacement, and editor event wiring regressions pass |
| US-09 | As a reviewer, I want to drag a video into the app, so I can open it without using the file picker.                                                                                                                                                | **Nice to have** |                                                 Strong — accepts video files, ignores other files, and verifies the drop listener wiring |
| US-10 | As a reviewer, I want keyboard shortcuts and playback-speed controls, so I can navigate and review footage more efficiently.                                                                                                                       | **Nice to have** |                                   Strong — supported speed values, shortcut actions, editable targets, and event wiring regressions pass |
| US-11 | As a reviewer, I want tag types to be visually distinct and show tag counts, so I can scan the tag filters more easily.                                                                                                                            | **Fluff**        |                                                                                                        30% — estimated criteria coverage |
| US-12 | As an iPhone or iPad reviewer, I want to open shared video and JSON files in Safari without an app or server, review chapter comments and filter by tapping tags, use full-screen video and playback controls, and edit comments only when needed. | **Important**    | Strong — local-file guidance, mobile video non-persistence, tag filters, Safari fullscreen, speed/loop, and edit/cancel regressions pass |
| US-13 | As a reviewer, I want one self-contained build file, so I can use or host Loci without fetching separate app assets.                                                                                                                               | **Important**    |                                     Strong — build emits only one HTML file with embedded script/styles and no external asset references |

Coverage percentages above are estimates of user-story criteria exercised by
regression assertions, not instrumented line or branch coverage. A test that
hangs or fails does not count as effective coverage. The baseline is not a
claim that any story meets the strong-coverage bar defined in
[`.github/copilot-instructions.md`](.github/copilot-instructions.md).

## Scope notes

- Loci reviews existing chapter markers; creating, editing, or deleting video
  chapter markers is not a supported story.
- Comment editing is available in the current single-mode workspace; separate
  Author and Review modes are not part of the current stories.
- Comment editing is collapsed until explicitly opened; saving or canceling
  returns to chapter review.
- The production build embeds the app script and generated styles in one
  `dist/index.html`; system fonts are used so no external assets are required.
- Recent project data is stored in IndexedDB. File handles are retained when
  supported; otherwise, the selected video file and imported JSON are stored
  locally, subject to browser storage quota. On iPhone and iPad the video is
  not cached; only project metadata and imported JSON are stored. Neither is
  uploaded.
- The compact MP4 fixture contains chapter metadata but no playable media
  stream, so it can test chapter parsing but not video playback.
