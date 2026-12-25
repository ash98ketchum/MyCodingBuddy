/** Discussion tags are stored as comma-separated text. Older posts may repeat a tag or use capitals. */
export const parseTags = (tags?: string | null): string[] => [
  ...new Set((tags ?? '').split(',').map((tag) => tag.trim().toLowerCase()).filter(Boolean)),
];
