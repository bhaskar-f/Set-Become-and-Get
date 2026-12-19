/* Turns the pieces of text pdf.js finds on a page into lines, paragraphs and table rows. Items are pdf.js text items:
   { str, transform: [a, b, c, d, e, f], width, height }. A plain function, so tests run it in Node. */
(function (root) {
  const median = (values) => { const sorted = values.slice().sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0; };
  function prepare(items) {
    return items.filter((item) => item.str && item.str.trim() !== '' || item.str === ' ').map((item) => ({
      text: item.str, x: item.transform[4], y: item.transform[5], w: item.width || 0, h: Math.abs(item.height || item.transform[3] || 10) || 10,
    })).filter((item) => item.text.trim() !== '');
  }
  // Lines from top to bottom, each with its pieces from left to right and its text.
  function lines(items) {
    const pieces = prepare(items).sort((a, b) => b.y - a.y || a.x - b.x);
    const out = [];
    for (const piece of pieces) {
      const line = out[out.length - 1];
      if (line && Math.abs(line.y - piece.y) <= 0.5 * Math.max(line.h, piece.h)) { line.pieces.push(piece); line.h = Math.max(line.h, piece.h); }
      else out.push({ y: piece.y, h: piece.h, pieces: [piece] });
    }
    for (const line of out) {
      line.pieces.sort((a, b) => a.x - b.x);
      let text = '';
      line.pieces.forEach((piece, index) => {
        const before = line.pieces[index - 1];
        if (before && piece.x - (before.x + before.w) > 0.15 * line.h && !/\s$/.test(text)) text += ' ';
        text += piece.text;
      });
      line.text = text.replace(/\s+/g, ' ').trim();
      line.left = line.pieces[0].x;
      line.right = line.pieces[line.pieces.length - 1].x + line.pieces[line.pieces.length - 1].w;
    }
    return out.filter((line) => line.text);
  }
  // Paragraphs: a new one starts after a bigger gap than the usual line spacing.
  function paragraphs(items) {
    const all = lines(items);
    if (!all.length) return [];
    const steps = [];
    for (let i = 1; i < all.length; i++) steps.push(all[i - 1].y - all[i].y);
    const usual = median(steps.filter((step) => step > 0)) || all[0].h * 1.2;
    const out = [];
    let current = [all[0].text];
    for (let i = 1; i < all.length; i++) {
      if (all[i - 1].y - all[i].y > usual * 1.45) { out.push(current.join(' ')); current = []; }
      current.push(all[i].text);
    }
    out.push(current.join(' '));
    return out;
  }
  // A table: pieces on a line far apart are separate cells; cells whose left edges line up share a column.
  function rows(items) {
    const all = lines(items);
    const cellsOf = (line) => {
      const cells = [];
      for (const piece of line.pieces) {
        const last = cells[cells.length - 1];
        if (last && piece.x - last.right <= 0.8 * line.h) { last.text += (piece.x - last.right > 0.15 * line.h ? ' ' : '') + piece.text; last.right = piece.x + piece.w; }
        else cells.push({ x: piece.x, right: piece.x + piece.w, text: piece.text });
      }
      return cells;
    };
    const perLine = all.map(cellsOf);
    const starts = perLine.flat().map((cell) => cell.x).sort((a, b) => a - b);
    const tolerance = Math.max(6, median(all.map((line) => line.h)) * 0.9);
    const anchors = [];
    for (const x of starts) { const last = anchors[anchors.length - 1]; if (last && x - last.max <= tolerance) { last.max = x; last.sum += x; last.n++; } else anchors.push({ max: x, sum: x, n: 1 }); }
    const columns = anchors.map((anchor) => anchor.sum / anchor.n);
    const table = perLine.map((cells) => {
      const row = new Array(columns.length).fill('');
      for (const cell of cells) {
        let best = 0;
        for (let c = 0; c < columns.length; c++) if (columns[c] <= cell.x + tolerance) best = c;
        row[best] = row[best] ? `${row[best]} ${cell.text}` : cell.text;
      }
      return row;
    });
    // Columns that stayed empty are dropped.
    const used = columns.map((_, c) => table.some((row) => row[c] !== ''));
    return table.map((row) => row.filter((_, c) => used[c])).filter((row) => row.some((cell) => cell !== ''));
  }
  // A page has a table when most of its lines have two cells or more under at least two columns.
  const looksLikeTable = (table) => table.length >= 2 && Math.max(0, ...table.map((row) => row.length)) >= 2 && table.filter((row) => row.filter(Boolean).length >= 2).length >= Math.ceil(table.length / 2);
  const api = { lines, paragraphs, rows, looksLikeTable };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetPdfText = api;
})(typeof window !== 'undefined' ? window : globalThis);
