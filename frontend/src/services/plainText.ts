/** The words of a formatted post without its markers, for previews. */
export const toPlainText = (text: string) =>
  text
    .replace(/```(?:[\w+#-]*\n)?([\s\S]*?)(?:```|$)/g, ' $1 ')
    .replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(^|[^\w*])(\*\*|\*)([^\s*](?:[^\n]*?[^\s*])?)\2(?![\w*])/g, '$1$3')
    .replace(/(^|[^\w])_([^\s_](?:[^_\n]*[^\s_])?)_(?!\w)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
