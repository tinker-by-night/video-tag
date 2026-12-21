namespace Loci {
  function setVideoWorkspaceVisible(visible: boolean): void {
    const method = visible ? 'remove' : 'add';
    [
      els.videoHeaderActions,
      els.videoUtilityBar,
      els.chapterSidebar,
      els.btnFullscreen,
    ].forEach((element) => element.classList[method]('hidden'));
  }

  interface FullscreenVideoElement extends HTMLVideoElement {
    webkitEnterFullscreen?: () => void;
  }

  export async function enterVideoFullscreen(): Promise<void> {
    const video = els.videoPlayer as FullscreenVideoElement;
    if (video.webkitEnterFullscreen) {
      video.webkitEnterFullscreen();
      return;
    }
    if (!video.requestFullscreen) {
      throw new Error('Fullscreen playback is not supported in this browser');
    }
    await video.requestFullscreen();
  }

  export function getSidecarFilename(videoFilename: string): string {
    const extensionIndex = videoFilename.lastIndexOf('.');
    const basename =
      extensionIndex > 0
        ? videoFilename.slice(0, extensionIndex)
        : videoFilename;
    return `${basename}.json`;
  }

  function clearVideoChapters(): void {
    state.chapters = [];
    state.selectedTags.clear();
    state.matchMode = 'ANY';
    state.searchQuery = '';
    state.activeChapterId = null;
    renderAll();
  }

  interface CommentBackup {
    chapters: Chapter[];
    savedAt: string;
  }

  function isChapter(value: unknown): value is Chapter {
    if (typeof value !== 'object' || value === null) return false;
    const chapter = value as Record<string, unknown>;
    return (
      typeof chapter.id === 'string' &&
      typeof chapter.timestamp === 'number' &&
      typeof chapter.title === 'string' &&
      typeof chapter.comment === 'string' &&
      Array.isArray(chapter.tags) &&
      chapter.tags.every((tag: unknown) => typeof tag === 'string')
    );
  }

  function getCommentStorageKey(file: File): string {
    return `loci-comment-backup:${JSON.stringify([
      file.name,
      file.size,
      file.lastModified,
    ])}`;
  }

  function readCommentBackup(key: string): CommentBackup | null {
    const stored = localStorage.getItem(key);
    if (!stored) return null;
    const backup: unknown = JSON.parse(stored);
    if (typeof backup !== 'object' || backup === null) {
      throw new Error('Stored comment recovery data is invalid');
    }
    const data = backup as Record<string, unknown>;
    if (
      !Array.isArray(data.chapters) ||
      !data.chapters.every(isChapter) ||
      typeof data.savedAt !== 'string'
    ) {
      throw new Error('Stored comment recovery data is invalid');
    }
    return { chapters: data.chapters, savedAt: data.savedAt };
  }

  function mergeRecoveredComments(
    chapters: Chapter[],
    recovered: Chapter[] | null,
  ): Chapter[] {
    if (!recovered) return chapters;
    return chapters.map((chapter) => {
      const saved = recovered.find(
        (item) =>
          item.id === chapter.id ||
          (item.timestamp === chapter.timestamp &&
            item.title === chapter.title),
      );
      return saved
        ? { ...chapter, comment: saved.comment, tags: [...saved.tags] }
        : chapter;
    });
  }

  export function loadLocalVideoFile(
    file: File,
    fileHandle: PersistentFileHandle | null = null,
    sidecarHandle: PersistentFileHandle | null = null,
  ): void {
    if (!file) return;
    clearVideoChapters();
    setVideoWorkspaceVisible(true);
    if (state.currentVideoUrl && state.currentVideoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.currentVideoUrl);
    }
    const url = URL.createObjectURL(file);
    state.currentVideoUrl = url;
    state.currentVideoName = file.name;
    state.currentVideoFile = file;
    state.currentVideoHandle = fileHandle;
    state.currentSidecarHandle = sidecarHandle;
    state.currentVideoStorageKey = getCommentStorageKey(file);
    state.recoveredChapters = null;
    let recoveredAt: string | null = null;
    try {
      const backup = readCommentBackup(state.currentVideoStorageKey);
      if (backup) {
        state.recoveredChapters = backup.chapters;
        state.chapters = backup.chapters.map((chapter) => ({
          ...chapter,
          tags: [...chapter.tags],
        }));
        state.activeChapterId = state.chapters[0]?.id ?? null;
        renderAll();
        recoveredAt = new Date(backup.savedAt).toLocaleString();
      }
    } catch (error) {
      showToast(
        `Could not recover browser-saved comments: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    els.videoPlayer.src = url;
    els.videoPlayer.classList.remove('hidden');
    els.videoEmptyState.classList.add('hidden');
    els.loadedVideoName.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB • Local)`;
    els.videoModal.classList.add('hidden');
    renderAll();
    showToast(
      recoveredAt
        ? `Loaded "${file.name}" and recovered saved comments (${recoveredAt})`
        : `Loaded "${file.name}" locally`,
    );

    const videoUrl = url;
    void readMp4Chapters(file)
      .then((chapters) => {
        if (state.currentVideoUrl !== videoUrl || chapters.length === 0) return;
        if (state.chapters.length > 0) {
          showToast(
            `Found ${chapters.length} embedded chapters; existing chapters were kept`,
          );
          return;
        }

        state.chapters = chapters;
        state.activeChapterId = chapters[0].id;
        renderAll();
        showToast(`Loaded ${chapters.length} embedded chapters`);
      })
      .catch((error: unknown) => {
        if (state.currentVideoUrl !== videoUrl) return;
        const message = error instanceof Error ? error.message : String(error);
        showToast(`Could not read embedded chapters: ${message}`);
      });
  }

  export function handleVideoDrop(file: File | undefined): void {
    if (file?.type.startsWith('video/')) loadLocalVideoFile(file);
  }

  // Import / Export
  function getJsonPayload(chapters: Chapter[] = state.chapters): object {
    return {
      app: 'Loci',
      version: 1,
      exportedAt: new Date().toISOString(),
      chapters,
    };
  }

  export function exportJson(): void {
    const payload = getJsonPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const filename = state.currentVideoName
      ? getSidecarFilename(state.currentVideoName)
      : 'chapters.json';
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filename}`);
  }

  export async function persistCommittedComments(): Promise<{
    recovered: boolean;
    exported: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];
    let recovered = false;
    let exported = false;
    const storageKey = state.currentVideoStorageKey;
    const sidecarHandle = state.currentSidecarHandle;
    const committedChapters = state.chapters.map((chapter) => ({
      ...chapter,
      tags: [...chapter.tags],
    }));

    if (storageKey) {
      try {
        const backup: CommentBackup = {
          chapters: committedChapters,
          savedAt: new Date().toISOString(),
        };
        localStorage.setItem(storageKey, JSON.stringify(backup));
        if (state.currentVideoStorageKey === storageKey) {
          state.recoveredChapters = committedChapters;
        }
        recovered = true;
      } catch (error) {
        errors.push(
          `browser recovery failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    if (sidecarHandle) {
      try {
        const permissionOptions = { mode: 'readwrite' as const };
        const granted =
          await sidecarHandle.requestPermission(permissionOptions);
        if (granted !== 'granted') {
          throw new Error(
            `write permission for ${sidecarHandle.name} was not granted`,
          );
        }
        const writable = await sidecarHandle.createWritable();
        await writable.write(
          JSON.stringify(getJsonPayload(committedChapters), null, 2),
        );
        await writable.close();
        exported = true;
      } catch (error) {
        errors.push(
          `JSON auto-export failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return { recovered, exported, errors };
  }

  export async function handleImportFile(
    file: File,
    expectedFilename?: string,
  ): Promise<boolean> {
    if (!file) return false;
    if (
      expectedFilename &&
      file.name.toLowerCase() !== expectedFilename.toLowerCase()
    ) {
      showToast(`Choose the matching file: ${expectedFilename}`);
      return false;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : parsed.chapters;
      if (!Array.isArray(list)) throw new Error('Invalid JSON structure');
      const importedChapters = list.map((item, i) => ({
        id: item.id || `ch-${Date.now()}-${i}`,
        timestamp: parseTimestamp(item.timestamp),
        title: String(item.title || `Chapter ${i + 1}`),
        comment: String(item.comment || ''),
        tags:
          Array.isArray(item.tags) && item.tags.length > 0
            ? Array.from(
                new Set([
                  ...item.tags.map((tag: unknown) => String(tag)),
                  ...extractTags(item.comment, ''),
                ]),
              )
            : extractTags(item.comment, ''),
      }));
      state.chapters = mergeRecoveredComments(
        importedChapters,
        state.recoveredChapters,
      );
      state.activeChapterId = state.chapters[0]?.id ?? null;
      state.selectedTags.clear();
      renderAll();
      showToast(`Imported ${state.chapters.length} chapters from JSON`);
      return true;
    } catch (error) {
      showToast(
        `Import error: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
