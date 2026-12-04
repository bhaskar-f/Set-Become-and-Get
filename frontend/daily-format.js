// Daily Learning "paste from AI": reads the AI's JSON answer, checks each day and
// returns objects the API accepts. Works in the browser and in Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SetBGetDailyFormat = api;
})(typeof self !== "undefined" ? self : this, function () {
  const AFFAIR = { title: 240, summary: 1800, whyItMatters: 1200, source: 240, sourceUrl: 1000, imageUrl: 1000 };
  const WORD = { word: 80, pronunciation: 100, partOfSpeech: 40, meaning: 500, example: 700, synonyms: 240, imageUrl: 1000 };
  const text = (value) => (value == null ? "" : String(Array.isArray(value) ? value.join(", ") : value).trim());
  const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
  const isUrl = (value) => { try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; } };

  function clean(item, fields, label, errors) {
    const result = {};
    for (const [key, max] of Object.entries(fields)) {
      result[key] = text(item?.[key]);
      if (result[key].length > max) errors.push(`${label}: ${key} is longer than ${max} characters.`);
    }
    if (result.imageUrl && !(isUrl(result.imageUrl) && result.imageUrl.startsWith("https://"))) errors.push(`${label}: image link must start with https://.`);
    return result;
  }

  // usedWords: Map of lower-case word -> the date it already appears on.
  function parseAnswer(answer, { usedWords = new Map() } = {}) {
    const errors = [], warnings = [], days = [];
    const source = String(answer || "").trim();
    if (!source) return { days, errors: ["Paste the AI answer first."], warnings };
    const fence = source.match(/```(?:json)?[^\n]*\n([\s\S]*?)```/);
    const body = fence ? fence[1] : source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1);
    let data;
    try { data = JSON.parse(body); } catch (error) { return { days, errors: [`The answer is not valid JSON: ${error.message}`], warnings }; }
    const list = Array.isArray(data?.days) ? data.days : data?.date ? [data] : [];
    if (!list.length) return { days, errors: ['No days found. The JSON needs a "days" list.'], warnings };
    if (list.length > 31) errors.push("Paste at most 31 days at a time.");
    const seenDates = new Set(), seenWords = new Map();
    list.forEach((day, index) => {
      const date = text(day?.date);
      const label = date || `Day ${index + 1}`;
      if (!isDate(date)) errors.push(`${label}: date must be YYYY-MM-DD.`);
      else if (seenDates.has(date)) errors.push(`${date} appears twice.`);
      seenDates.add(date);
      const affairs = (Array.isArray(day?.currentAffairs) ? day.currentAffairs : []).map((item, i) => {
        const name = `${label}, story ${i + 1}`;
        const cleaned = clean(item, AFFAIR, name, errors);
        cleaned.importantTakeaways = (Array.isArray(item?.importantTakeaways) ? item.importantTakeaways : []).map(text).filter(Boolean);
        if (cleaned.importantTakeaways.length > 12 || cleaned.importantTakeaways.some((x) => x.length > 500)) errors.push(`${name}: use at most 12 takeaways of 500 characters.`);
        if (cleaned.title.length < 2 || cleaned.summary.length < 2) errors.push(`${name}: needs a title and a summary.`);
        if (cleaned.sourceUrl && !isUrl(cleaned.sourceUrl)) errors.push(`${name}: source link is not a valid web address.`);
        if (!cleaned.sourceUrl) warnings.push(`${name}: no source link. Check the facts before publishing.`);
        return cleaned;
      });
      const words = (Array.isArray(day?.vocabulary) ? day.vocabulary : []).map((item, i) => {
        const name = `${label}, word ${i + 1}`;
        const cleaned = clean(item, WORD, name, errors);
        if (!cleaned.word || !cleaned.meaning || !cleaned.example) errors.push(`${name}: needs the word, meaning and example.`);
        const key = cleaned.word.toLowerCase();
        const earlier = seenWords.get(key) || (usedWords.get(key) !== date && usedWords.get(key));
        if (key && earlier) warnings.push(`${name}: "${cleaned.word}" is already used on ${earlier}.`);
        if (key) seenWords.set(key, date);
        return cleaned;
      });
      if (affairs.length > 20) errors.push(`${label}: at most 20 stories.`);
      if (words.length > 10) errors.push(`${label}: at most 10 words.`);
      if (words.length < 10) warnings.push(`${label}: ${words.length} of 10 words. It can be saved as a draft but not published.`);
      if (!affairs.length) warnings.push(`${label}: no current-affairs stories.`);
      days.push({ date, currentAffairs: affairs, vocabulary: words });
    });
    return { days, errors, warnings };
  }
  const toAnswer = (days) => `\`\`\`json\n${JSON.stringify({ days: days.map(({ date, currentAffairs, vocabulary }) => ({ date, currentAffairs, vocabulary })) }, null, 2)}\n\`\`\``;
  return { parseAnswer, toAnswer };
});
