/* Word-by-word differences between two texts. diffWords(a, b) gives a list of { type: 'same' | 'del' | 'ins', text } in reading order,
   where 'del' is in a only and 'ins' is in b only. A plain function, so tests run it in Node. */
(function (root) {
  const words = (text) => String(text || '').split(/\s+/).filter(Boolean);
  const MAX_CELLS = 4000000;
  function diffWords(a, b) {
    const x = words(a), y = words(b);
    let start = 0;
    while (start < x.length && start < y.length && x[start] === y[start]) start++;
    let endX = x.length, endY = y.length;
    while (endX > start && endY > start && x[endX - 1] === y[endY - 1]) { endX--; endY--; }
    const middleX = x.slice(start, endX), middleY = y.slice(start, endY);
    const ops = x.slice(0, start).map((text) => ({ type: 'same', text }));
    const n = middleX.length, m = middleY.length;
    if (n * m > MAX_CELLS) {
      // Too much changed to line up word by word: shown as one removed and one added block.
      middleX.forEach((text) => ops.push({ type: 'del', text }));
      middleY.forEach((text) => ops.push({ type: 'ins', text }));
    } else if (!n || !m) {
      middleX.forEach((text) => ops.push({ type: 'del', text }));
      middleY.forEach((text) => ops.push({ type: 'ins', text }));
    } else {
      // Longest common run of words, by the classic table (lengths from the end).
      const width = m + 1;
      const table = new Uint32Array((n + 1) * width);
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i * width + j] = middleX[i] === middleY[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
      let i = 0, j = 0;
      while (i < n && j < m) {
        if (middleX[i] === middleY[j]) { ops.push({ type: 'same', text: middleX[i] }); i++; j++; }
        else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) ops.push({ type: 'del', text: middleX[i++] });
        else ops.push({ type: 'ins', text: middleY[j++] });
      }
      while (i < n) ops.push({ type: 'del', text: middleX[i++] });
      while (j < m) ops.push({ type: 'ins', text: middleY[j++] });
    }
    y.slice(endY).forEach((text) => ops.push({ type: 'same', text }));
    // Neighbouring words of one kind become one piece.
    const merged = [];
    for (const op of ops) {
      const last = merged[merged.length - 1];
      if (last && last.type === op.type) last.text += ` ${op.text}`; else merged.push({ ...op });
    }
    return merged;
  }
  const counts = (ops) => ({ added: ops.filter((op) => op.type === 'ins').reduce((s, op) => s + op.text.split(' ').length, 0), removed: ops.filter((op) => op.type === 'del').reduce((s, op) => s + op.text.split(' ').length, 0) });
  const api = { diffWords, counts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetTextDiff = api;
})(typeof window !== 'undefined' ? window : globalThis);
