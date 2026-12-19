namespace Loci {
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
    const clean = String(raw || '').trim();
    if (!clean) return '';
    if (
      clean.startsWith('#') ||
      clean.startsWith('@') ||
      clean.startsWith('/')
    ) {
      return clean;
    }
    return `#${clean}`;
  }

  // Color-coded badge classes based on semantic prefix
  export function getTagBadgeClasses(tag: string, isActive = false): string {
    const prefix = (tag || '')[0];
    if (prefix === '@') {
      return isActive
        ? 'bg-emerald-100 text-emerald-900 border-emerald-500 ring-1 ring-emerald-500/40'
        : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100';
    }
    if (prefix === '/') {
      return isActive
        ? 'bg-amber-100 text-amber-950 border-amber-500 ring-1 ring-amber-500/40'
        : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100';
    }
    return isActive
      ? 'bg-indigo-100 text-indigo-900 border-indigo-500 ring-1 ring-indigo-500/40'
      : 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100';
  }

  // URL-safe extraction of #, @, and / tags from comment + extra tags input
  export function extractTags(
    commentText: string,
    extraTagsStr: string,
  ): string[] {
    const set = new Set<string>();
    // Only match #, @, or / at start of text or immediately after whitespace (ignores URLs like https://...)
    const tagRegex = /(?:^|\s)([#@/][a-zA-Z0-9_-]+)/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(commentText || '')) !== null) {
      set.add(match[1]);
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
    const tagRegex = /(?:^|\s)([#@/][a-zA-Z0-9_-]*)/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(commentText || '')) !== null) {
      const start =
        match.index +
        (match[0].startsWith(match[1]) ? 0 : match[0].length - match[1].length);
      const end = start + match[1].length;
      if (caretPosition < start || caretPosition > end) continue;

      const query = match[1];
      if (query.length < 2) return null;

      const suggestions = Array.from(
        new Set(existingTags.map(normalizeTag).filter(Boolean)),
      )
        .filter(
          (tag) =>
            tag.toLowerCase().startsWith(query.toLowerCase()) && tag !== query,
        )
        .sort((a, b) => a.localeCompare(b));
      return suggestions.length > 0 ? { start, end, suggestions } : null;
    }
    return null;
  }

  export function replaceTagSuggestion(
    comment: string,
    start: number,
    end: number,
    tag: string,
  ): string {
    return comment.slice(0, start) + tag + comment.slice(end);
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
      const normalized = normalizeTag(tag);
      const isSelected = state.selectedTags.has(normalized);
      const cls = getTagBadgeClasses(normalized, isSelected);
      return `${lead}<button type="button" data-inline-tag="${escapeHtml(normalized)}" class="inline-tag inline-flex items-center px-1.5 py-0.25 mx-0.5 rounded-full text-[10px] font-medium border transition ${cls}">${escapeHtml(tag)}</button>`;
    });
  }

  export function renderEditableComment(comment: string): string {
    const escaped = escapeHtml(comment || '');
    return escaped.replace(/(^|\s)([#@/][a-zA-Z0-9_-]+)/g, (_, lead, tag) => {
      const normalized = normalizeTag(tag);
      const cls = getTagBadgeClasses(normalized);
      return `${lead}<span class="inline-flex items-center px-1.5 py-0.25 mx-0.5 rounded-full text-[10px] font-medium border ${cls}">${escapeHtml(tag)}</span>`;
    });
  }
}
