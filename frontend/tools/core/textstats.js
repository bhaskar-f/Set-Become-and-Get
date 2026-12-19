/* Counts for a text: words, letters (as a reader sees them, so a Hindi or Bengali letter with its signs counts once), sentences, paragraphs.
   A plain function, so tests run it in Node. */
(function (root) {
  const graphemes = (text) => {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) { let n = 0; for (const _ of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) n++; return n; }
    return [...text].length;
  };
  function stats(text) {
    const value = String(text || '').replace(/\r\n?/g, '\n');
    const words = value.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
    const noSpaces = value.replace(/\s+/g, '');
    // A sentence ends at . ? ! or the Hindi and Bengali danda; a last piece without an end mark counts as one.
    const sentences = (value.match(/[^.!?।॥\n][^.!?।॥]*(?:[.!?।॥]+|$)/g) || []).filter((piece) => /[\p{L}\p{N}]/u.test(piece)).length;
    const paragraphs = value.split(/\n\s*\n/).filter((piece) => piece.trim()).length;
    const lines = value ? value.split('\n').filter((line) => line.trim()).length : 0;
    return { words, chars: graphemes(value), charsNoSpaces: graphemes(noSpaces), sentences, paragraphs, lines, readingMinutes: words / 200, typingMinutes: words / 40 };
  }
  const api = { stats };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetTextStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
