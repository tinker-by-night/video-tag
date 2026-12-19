namespace ChapterVault {
    export function loadLocalVideoFile(file: File): void {
    if (!file) return;
    if (state.currentVideoUrl && state.currentVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.currentVideoUrl);
    }
    const url = URL.createObjectURL(file);
    state.currentVideoUrl = url;
    els.videoPlayer.src = url;
    els.videoPlayer.classList.remove('hidden');
    els.videoEmptyState.classList.add('hidden');
    els.loadedVideoName.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB • Local)`;
    els.videoModal.classList.add('hidden');
    showToast(`Loaded "${file.name}" locally`);

    const videoUrl = url;
    void readMp4Chapters(file)
        .then((chapters) => {
        if (state.currentVideoUrl !== videoUrl || chapters.length === 0) return;
        if (state.chapters.length > 0) {
            showToast(`Found ${chapters.length} embedded chapters; existing chapters were kept`);
            return;
        }

        state.chapters = chapters;
        state.activeChapterId = chapters[0].id;
        saveToStorage();
        renderAll();
        showToast(`Loaded ${chapters.length} embedded chapters`);
        })
        .catch((error: unknown) => {
        if (state.currentVideoUrl !== videoUrl) return;
        const message = error instanceof Error ? error.message : String(error);
        showToast(`Could not read embedded chapters: ${message}`);
        });
    }

    export function loadDirectVideoUrl(url: string): void {
    const clean = (url || '').trim();
    if (!clean) return;
    if (state.currentVideoUrl && state.currentVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(state.currentVideoUrl);
    }
    state.currentVideoUrl = clean;
    els.videoPlayer.src = clean;
    els.videoPlayer.classList.remove('hidden');
    els.videoEmptyState.classList.add('hidden');
    els.loadedVideoName.textContent = `Direct Link: ${clean.slice(0, 48)}${clean.length > 48 ? '...' : ''}`;
    els.videoModal.classList.add('hidden');
    showToast('Loaded video URL');
    }

    // Import / Export
    export function exportJson(): void {
    const payload = {
        app: 'ChapterVault',
        version: 1,
        exportedAt: new Date().toISOString(),
        chapters: state.chapters,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chapters.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Exported chapters.json');
    }

    function parseCsvLine(line: string): string[] {
    const result = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
        } else {
            inQuotes = !inQuotes;
        }
        } else if (ch === ',' && !inQuotes) {
        result.push(cur);
        cur = '';
        } else {
        cur += ch;
        }
    }
    result.push(cur);
    return result;
    }

    export function handleImportFile(file: File): void {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        const text = String(reader.result || '');
        try {
        if (file.name.toLowerCase().endsWith('.csv')) {
            const lines = text.split(/\r?\n/).filter((l) => l.trim());
            if (lines.length === 0) throw new Error('Empty CSV file');
            const startIdx = /timestamp|time/i.test(lines[0]) ? 1 : 0;
            const imported = [];
            for (let i = startIdx; i < lines.length; i++) {
            const cols = parseCsvLine(lines[i]);
            if (cols.length < 2) continue;
            const ts = parseTimestamp(cols[0]);
            const title = (cols[1] || `Chapter ${i}`).trim();
            const comment = (cols[2] || '').trim();
            const extraTags = (cols[3] || '').trim();
            imported.push({
                id: `ch-${Date.now()}-${i}`,
                timestamp: ts,
                title,
                comment,
                tags: extractTags(comment, extraTags),
            });
            }
            if (imported.length === 0) throw new Error('No valid rows found');
            state.chapters = imported;
            showToast(`Imported ${imported.length} chapters from CSV`);
        } else {
            const parsed = JSON.parse(text);
            const list = Array.isArray(parsed) ? parsed : parsed.chapters;
            if (!Array.isArray(list)) throw new Error('Invalid JSON structure');
            state.chapters = list.map((item, i) => ({
            id: item.id || `ch-${Date.now()}-${i}`,
            timestamp: parseTimestamp(item.timestamp),
            title: String(item.title || `Chapter ${i + 1}`),
            comment: String(item.comment || ''),
            tags: Array.isArray(item.tags) && item.tags.length > 0
                ? Array.from(new Set([...item.tags.map((t: unknown) => String(t).toLowerCase()), ...extractTags(item.comment, '')]))
                : extractTags(item.comment, ''),
            }));
            showToast(`Imported ${state.chapters.length} chapters from JSON`);
        }
        state.selectedTags.clear();
        saveToStorage();
        renderAll();
        } catch (err) {
        showToast(`Import error: ${err instanceof Error ? err.message : String(err)}`);
        }
    };
    reader.readAsText(file);
    }
}
