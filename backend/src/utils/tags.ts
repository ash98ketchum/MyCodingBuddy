/** "Greedy, ,greedy" becomes "greedy", so one topic never shows up as several. */
export const normalizeTags = (tags?: string | null): string => {
    const names = (tags ?? '').split(',').map((tag) => tag.trim().replace(/\s+/g, ' ').toLowerCase());
    return [...new Set(names.filter(Boolean))].join(',');
};
