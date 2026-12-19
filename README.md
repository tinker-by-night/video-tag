I want an app that lets me
- take a video 1GB or smaller, already split into 50-150 chapters
- add comments to each chapter, with tags written directly in the comment
- reuse existing tags with type-ahead suggestions while typing

Then share the video with others to review.  When reviewing, they can
- see the comments
- click a tag to filter and see only other chapters that include that tag

However the video is only accessible to those with a link.  Ideally it’s in a private file share, like a drive, and not hosted on a website.

---

Can we add two types of tags?

# for a thing or event
@ for a person

Are there any other commonly used syntax we should consider?  Maybe / for something?

---

Let’s use # and @ as you described, and / for an action

They are all treated the same by the app, but they have semantic for users.  They can also be color coded differently.

Please update the app

## Build and package

The app is authored in TypeScript under `src/`. Install the build dependency and create the static distribution with:

```sh
npm install
npm run typecheck
npm test
npm run build
```

The build writes `dist/index.html` and a bundled classic script at `dist/main.js`. Open `dist/index.html` directly in a browser or ZIP the contents of `dist/` for distribution; no server or runtime installation is required. Tailwind CSS and fonts are loaded from their CDNs, so internet access is needed for those styling assets.

The TypeScript is split into `state.ts`, `tags.ts`, `chapters.ts`, `mp4-chapters.ts`, `media.ts`, and `main.ts`. Locally loaded MP4 files have their embedded QuickTime chapter tracks read on-device and added to the chapter list. The build bundles these into a single script so it remains compatible with browsers' `file://` restrictions on JavaScript modules.

## Chapter JSON sidecars

Chapter comments are kept in memory and exported as a JSON sidecar named after the video: `review.mp4` uses `review.json`. When a video is opened, the app asks you to choose that matching JSON file; cancel the picker to continue without it. Browsers cannot search a local folder for sibling files automatically, so the file picker is used to locate the sidecar. Exporting while a video is loaded uses the same filename convention. Chapter data is not restored from browser storage, so a refresh starts with an empty chapter list.

The chapter parser tests include a compact fixture extracted from the first five chapter samples in the supplied Game 2 video; the full video is not included.
