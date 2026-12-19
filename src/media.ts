namespace Loci {
  function setVideoWorkspaceVisible(visible: boolean): void {
    const method = visible ? 'remove' : 'add';
    [els.videoHeaderActions, els.videoUtilityBar, els.chapterSidebar].forEach(
      (element) => element.classList[method]('hidden'),
    );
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

  export function loadLocalVideoFile(
    file: File,
    fileHandle: PersistentFileHandle | null = null,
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
    state.currentVideoHandle = fileHandle;
    els.videoPlayer.src = url;
    els.videoPlayer.classList.remove('hidden');
    els.videoEmptyState.classList.add('hidden');
    els.loadedVideoName.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB • Local)`;
    els.videoModal.classList.add('hidden');
    renderAll();
    showToast(`Loaded "${file.name}" locally`);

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
  export function exportJson(): void {
    const payload = {
      app: 'Loci',
      version: 1,
      exportedAt: new Date().toISOString(),
      chapters: state.chapters,
    };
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
      state.chapters = list.map((item, i) => ({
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
