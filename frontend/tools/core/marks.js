/* Marks, percentage and CGPA conversions. CBSE's rule is percentage = CGPA x 9.5; other boards and universities use other numbers, so the
   multiplier is a parameter. Plain functions, so tests run them in Node. */
(function (root) {
  const round = (value, places = 2) => Math.round(value * 10 ** places) / 10 ** places;
  const valid = (...values) => values.every((value) => Number.isFinite(value));
  const marksToPercent = (obtained, total) => (valid(obtained, total) && total > 0 && obtained >= 0 && obtained <= total ? round((obtained / total) * 100) : null);
  const cgpaToPercent = (cgpa, multiplier = 9.5) => (valid(cgpa, multiplier) && cgpa >= 0 && multiplier > 0 && cgpa * multiplier <= 100.0001 ? round(cgpa * multiplier) : null);
  const percentToCgpa = (percent, multiplier = 9.5) => (valid(percent, multiplier) && percent >= 0 && percent <= 100 && multiplier > 0 ? round(percent / multiplier) : null);
  // Marks in several subjects: [{ obtained, total }] -> { obtained, total, percent }.
  function subjects(list) {
    const rows = list.filter((row) => valid(row.obtained, row.total) && row.total > 0);
    if (!rows.length || rows.some((row) => row.obtained < 0 || row.obtained > row.total)) return null;
    const obtained = rows.reduce((sum, row) => sum + row.obtained, 0), total = rows.reduce((sum, row) => sum + row.total, 0);
    return { obtained, total, percent: round((obtained / total) * 100) };
  }
  // The division most boards use for a percentage.
  const division = (percent) => (percent >= 60 ? 'first' : percent >= 45 ? 'second' : percent >= 33 ? 'third' : 'fail');
  const api = { marksToPercent, cgpaToPercent, percentToCgpa, subjects, division };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetMarks = api;
})(typeof window !== 'undefined' ? window : globalThis);
