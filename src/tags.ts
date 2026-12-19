namespace ChapterVault {
    // Time formatting & parsing helpers
    export function formatTime(sec: number): string {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`;
    }

    export function parseTimestamp(str: unknown): number {
    if (typeof str === 'number') return Math.max(0, Math.floor(str));
    const clean = String(str || '').trim();
    if (/^\d+$/.test(clean)) return parseInt(clean, 10);
    const parts = clean.split(':').map((p) => parseInt(p, 10));
    if (parts.some(isNaN)) return 0;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
    }

    // Normalize a tag so it keeps its semantic prefix (#, @, or /)
    export function normalizeTag(raw: unknown): string {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean.startsWith('#') || clean.startsWith('@') || clean.startsWith('/')) {
        return clean;
    }
    return `#${clean}`;
    }

    // Color-coded badge classes based on semantic prefix
    export function getTagBadgeClasses(tag: string, isActive = false): string {
    const prefix = (tag || '')[0];
    if (prefix === '@') {
        return isActive
        ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/70 ring-1 ring-emerald-500/40'
        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30';
    }
    if (prefix === '/') {
        return isActive
        ? 'bg-amber-500/30 text-amber-200 border-amber-400/70 ring-1 ring-amber-500/40'
        : 'bg-amber-500/20 text-amber-300 border-amber-500/30 hover:bg-amber-500/30';
    }
    return isActive
        ? 'bg-indigo-500/30 text-indigo-200 border-indigo-400/70 ring-1 ring-indigo-500/40'
        : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/30';
    }

    // URL-safe extraction of #, @, and / tags from comment + extra tags input
    export function extractTags(commentText: string, extraTagsStr: string): string[] {
    const set = new Set<string>();
    // Only match #, @, or / at start of text or immediately after whitespace (ignores URLs like https://...)
    const tagRegex = /(?:^|\s)([#@/][a-zA-Z0-9_-]+)/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(commentText || '')) !== null) {
        set.add(match[1].toLowerCase());
    }
    if (extraTagsStr) {
        extraTagsStr
        .split(/[\s,]+/)
        .map(normalizeTag)
        .filter(Boolean)
        .forEach((t) => set.add(t));
    }
    return Array.from(set);
    }

    export function getTagSuggestions(
    commentText: string,
    caretPosition: number,
    existingTags: string[],
    ): { start: number; end: number; suggestions: string[] } | null {
    const tagRegex = /[#@/][a-zA-Z0-9_-]*/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(commentText)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        if ((start > 0 && !/\s/.test(commentText[start - 1])) || caretPosition < start || caretPosition > end) {
        continue;
        }

        const query = match[0].toLowerCase();
        if (query.length < 2) return null;

        const suggestions = Array.from(new Set(existingTags.map(normalizeTag).filter(Boolean)))
        .filter((tag) => tag.startsWith(query) && tag !== query)
        .sort((a, b) => a.localeCompare(b));
        return suggestions.length > 0 ? { start, end, suggestions } : null;
    }
    return null;
    }

    export function escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
    }

    // Convert #, @, and / tags inside a comment into clickable color-coded pills (URL-safe)
    export function renderCommentWithClickableTags(comment: string): string {
    const escaped = escapeHtml(comment || '');
    return escaped.replace(/(^|\s)([#@/][a-zA-Z0-9_-]+)/g, (_, lead, tag) => {
        const lower = tag.toLowerCase();
        const isSelected = state.selectedTags.has(lower);
        const cls = getTagBadgeClasses(lower, isSelected);
        return `${lead}<button type="button" data-inline-tag="${escapeHtml(lower)}" class="inline-tag inline-flex items-center px-1.5 py-0.25 mx-0.5 rounded-full text-[10px] font-medium border transition ${cls}">${escapeHtml(tag)}</button>`;
    });
    }
}
