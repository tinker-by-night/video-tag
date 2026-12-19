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

| ID | User story | Priority | Regression coverage baseline |
|---|---|---|---:|
| US-01 | As a reviewer, I want to open a local video and view its embedded chapter markers, so I can review chaptered footage privately. If the video has no chapters, the app should tell me. | **Must have** | 70% — estimated criteria coverage |
| US-02 | As a reviewer, I want to import chapter comments from a JSON sidecar and export my changes to JSON, so the review data can be loaded and shared separately from the video. | **Must have** | 45% — estimated criteria coverage |
| US-03 | As a reviewer, I want to add and save comments on existing chapters using `#`, `@`, and `/` tags, without changing the chapter markers. | **Must have** | 80% — estimated criteria coverage |
| US-04 | As a reviewer, I want to navigate between chapters and choose whether playback loops, continues, or skips chapters excluded by filters, so I can review relevant footage efficiently. | **Important** | 70% — estimated criteria coverage |
| US-05 | As a reviewer, I want to search chapters and filter by tags using ANY or ALL matching, so I can find relevant moments. | **Important** | 25% — estimated criteria coverage |
| US-06 | As a returning reviewer, I want to reopen a recent project with its video and JSON sidecar, so I do not have to browse for both files each time. | **Important** | 20% — estimated criteria coverage; recent-project tests currently hang |
| US-07 | As a reviewer, I want to remove a project from Recent Projects without opening it, so I can keep that list useful. | **Nice to have** | 0% effective — the existing test hangs before its assertions |
| US-08 | As a reviewer writing a comment, I want suggestions for existing tags, so I can reuse tags consistently. | **Nice to have** | 70% — estimated criteria coverage |
| US-09 | As a reviewer, I want to drag a video into the app, so I can open it without using the file picker. | **Nice to have** | 0% — no regression test |
| US-10 | As a reviewer, I want keyboard shortcuts and playback-speed controls, so I can navigate and review footage more efficiently. | **Nice to have** | 10% — estimated criteria coverage |
| US-11 | As a reviewer, I want tag types to be visually distinct and show tag counts, so I can scan the tag filters more easily. | **Fluff** | 30% — estimated criteria coverage |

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
- Opening recent projects depends on browser support for IndexedDB and the File
  System Access API; permission may be requested again.
- The compact MP4 fixture contains chapter metadata but no playable media
  stream, so it can test chapter parsing but not video playback.
