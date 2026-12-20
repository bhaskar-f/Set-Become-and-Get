// Set Become Get job format v2: parses an AI answer (```json + ```markdown blocks),
// checks it, converts the Markdown article into the site's document nodes,
// builds the job API payload, and evaluates eligibility for a candidate.
// Works in the browser (window.SetBGetJobFormat) and in Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SetBGetJobFormat = api;
})(typeof self !== "undefined" ? self : this, function () {
  const SECTIONS = [
    "Overview", "Important Dates", "Application Fee", "Vacancy Details", "Eligibility",
    "Age Limit", "Salary", "Selection Process", "Exam Pattern", "How to Apply",
    "Documents Required", "Important Instructions", "Important Links", "FAQ",
  ];
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const isBlank = (value) => value == null || (typeof value === "string" && !value.trim());

  // ---------- 1. Split the pasted answer ----------
  function extractBlocks(text) {
    const source = String(text || "").replace(/\r\n?/g, "\n").trim();
    const fences = [...source.matchAll(/```([a-zA-Z]*)[^\n]*\n([\s\S]*?)\n?```/g)];
    let json = fences.find((m) => m[1].toLowerCase() === "json")?.[2];
    let markdown = fences.find((m) => ["markdown", "md"].includes(m[1].toLowerCase()))?.[2];
    if (json == null) {
      // No fences: accept a bare JSON object followed by the article.
      const start = source.indexOf("{");
      const end = start < 0 ? -1 : matchingBrace(source, start);
      if (end > 0) {
        json = source.slice(start, end + 1);
        if (markdown == null) markdown = source.slice(end + 1).replace(/^```\w*\s*|```\s*$/g, "").trim();
      }
    } else if (markdown == null) {
      const last = fences.find((m) => m[1].toLowerCase() === "json");
      markdown = source.slice(last.index + last[0].length).replace(/^```\w*\s*|```\s*$/g, "").trim();
    }
    return { json: json == null ? null : json.trim(), markdown: (markdown || "").trim() };
  }
  function matchingBrace(text, start) {
    let depth = 0, inString = false, escaped = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) return i;
    }
    return -1;
  }

  // ---------- 2. Markdown -> document nodes ----------
  function inline(text) {
    const nodes = [];
    const pattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|(https?:\/\/[^\s<>()|]+[^\s<>()|.,;:])/g;
    let last = 0, match;
    const push = (value) => { if (value) nodes.push({ type: "span", text: value }); };
    while ((match = pattern.exec(text))) {
      push(text.slice(last, match.index));
      if (match[1]) nodes.push({ type: "a", attrs: { href: match[2] }, content: inline(match[1]) });
      else if (match[3] || match[4]) nodes.push({ type: "strong", content: inline(match[3] || match[4]) });
      else if (match[5]) nodes.push({ type: "em", content: inline(match[5]) });
      else if (match[6]) nodes.push({ type: "a", attrs: { href: match[6] }, content: [{ type: "span", text: match[6] }] });
      last = pattern.lastIndex;
    }
    push(text.slice(last));
    return nodes.length ? nodes : [{ type: "span", text: "" }];
  }
  const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
  const isTableSeparator = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
  function markdownToDocument(markdown) {
    const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
    const nodes = [];
    let paragraph = [];
    const flush = () => {
      if (paragraph.length) nodes.push({ type: "p", content: inline(paragraph.join(" ")) });
      paragraph = [];
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { flush(); continue; }
      const heading = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (heading) {
        flush();
        nodes.push({ type: heading[1].length <= 2 ? "h2" : "h3", content: inline(heading[2]) });
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { flush(); nodes.push({ type: "hr" }); continue; }
      if (trimmed.startsWith("|") && isTableSeparator(lines[i + 1] || "")) {
        flush();
        const header = cells(trimmed);
        const body = [];
        i += 2;
        while (i < lines.length && lines[i].trim().startsWith("|")) body.push(cells(lines[i++]));
        i--;
        const width = header.length;
        const row = (values, type) => ({
          type: "tr",
          content: Array.from({ length: width }, (_, index) => ({ type, content: inline(values[index] || "") })),
        });
        nodes.push({
          type: "table",
          content: [
            { type: "thead", content: [row(header, "th")] },
            ...(body.length ? [{ type: "tbody", content: body.map((values) => row(values, "td")) }] : []),
          ],
        });
        continue;
      }
      const bullet = trimmed.match(/^[-*+]\s+(.*)$/);
      const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
      if (bullet || numbered) {
        flush();
        const type = bullet ? "ul" : "ol";
        const items = [];
        while (i < lines.length) {
          const current = lines[i].trim();
          const m = type === "ul" ? current.match(/^[-*+]\s+(.*)$/) : current.match(/^\d+[.)]\s+(.*)$/);
          if (m) items.push(m[1]);
          else if (current && !/^(#|\|)/.test(current) && items.length && /^\s{2,}/.test(lines[i])) items[items.length - 1] += ` ${current}`;
          else break;
          i++;
        }
        i--;
        nodes.push({ type, content: items.map((item) => ({ type: "li", content: inline(item) })) });
        continue;
      }
      if (trimmed.startsWith(">")) { flush(); nodes.push({ type: "blockquote", content: inline(trimmed.replace(/^>\s?/, "")) }); continue; }
      paragraph.push(trimmed);
    }
    flush();
    return nodes;
  }
  const nodeText = (node) => (node.text || "") + (node.content || []).map(nodeText).join("");

  // ---------- 3. Check the data ----------
  function checkUrl(value, label, errors, warnings) {
    if (isBlank(value)) return;
    let url;
    try { url = new URL(value); } catch { errors.push(`${label} is not a valid link.`); return; }
    if (!["http:", "https:"].includes(url.protocol)) { errors.push(`${label} must start with http:// or https://.`); return; }
    if (!/(\.gov\.in|\.nic\.in|\.gov|\.ac\.in|\.edu\.in)$/i.test(url.hostname))
      warnings.push(`${label} is on ${url.hostname}, which is not a .gov.in or .nic.in site. Make sure it is the official source.`);
  }
  function checkDate(value, label, errors) {
    if (isBlank(value)) return null;
    if (!ISO_DATE.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
      errors.push(`${label} must be a date in YYYY-MM-DD format (got "${value}").`);
      return null;
    }
    return new Date(`${value}T00:00:00Z`);
  }
  function parseAnswer(text, { today = new Date(), categories = [], boardTypes = [] } = {}) {
    const errors = [], warnings = [];
    const { json, markdown } = extractBlocks(text);
    if (!String(text || "").trim()) return { data: null, markdown: "", document: [], errors: ["Paste the AI answer first."], warnings };
    let data = null;
    if (json == null) errors.push("Couldn't find the JSON block. The answer must start with a ```json block.");
    else {
      try { data = JSON.parse(json); }
      catch (error) { errors.push(`The JSON block is not valid JSON: ${error.message}`); }
    }
    if (data && (typeof data !== "object" || Array.isArray(data))) { errors.push("The JSON block must be a single { … } object."); data = null; }
    if (data) {
      if (isBlank(data.title)) errors.push("Title is missing.");
      if (isBlank(data.organization)) errors.push("Organisation is missing.");
      if (!isBlank(data.category) && categories.length && !categories.includes(data.category))
        warnings.push(`Category "${data.category}" is not one of the site's categories, so job matching may miss it.`);
      if (!isBlank(data.boardType) && boardTypes.length && !boardTypes.includes(data.boardType))
        warnings.push(`Board type "${data.boardType}" is not one of the site's board types.`);
      const dates = data.dates || {};
      const start = checkDate(dates.applyStart, "Apply start date", errors);
      const end = checkDate(dates.applyEnd, "Last date to apply", errors);
      checkDate(dates.feeLastDate, "Fee last date", errors);
      checkDate(dates.exam, "Exam date", errors);
      if (isBlank(dates.applyEnd)) warnings.push("No last date to apply. Expiry and deadline reminders won't work for this job.");
      else if (end && end < new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())))
        warnings.push(`The last date (${dates.applyEnd}) is in the past.`);
      if (start && end && start > end) errors.push("Apply start date is after the last date.");
      const links = data.links || {};
      checkUrl(links.notification, "Notification link", errors, warnings);
      checkUrl(links.apply, "Apply link", errors, warnings);
      checkUrl(links.website, "Website link", errors, warnings);
      if (isBlank(links.notification)) warnings.push("No official notification link.");
      if (data.totalVacancies != null && !Number.isInteger(data.totalVacancies)) errors.push("totalVacancies must be a whole number or null.");
      const posts = Array.isArray(data.posts) ? data.posts : [];
      if (!posts.length) errors.push("Add at least one entry in \"posts\".");
      posts.forEach((post, index) => {
        const label = `Post ${index + 1}${post?.name ? ` (${post.name})` : ""}`;
        if (!post || typeof post !== "object") { errors.push(`${label} is not an object.`); return; }
        if (isBlank(post.name)) errors.push(`${label} has no name.`);
        if (post.vacancies != null && !Number.isInteger(post.vacancies)) errors.push(`${label}: vacancies must be a whole number or null.`);
        const age = post.age || {};
        for (const key of ["min", "max"]) if (age[key] != null && (typeof age[key] !== "number" || age[key] < 0 || age[key] > 120)) errors.push(`${label}: age ${key} must be a number.`);
        if (age.min != null && age.max != null && age.min > age.max) errors.push(`${label}: minimum age is above maximum age.`);
        checkDate(age.cutoffDate, `${label}: age cutoff date`, errors);
        if ((age.min != null || age.max != null) && isBlank(age.cutoffDate)) warnings.push(`${label}: no age cutoff date, so the eligibility check will use the last date to apply.`);
        for (const [key, value] of Object.entries(post.relaxationYears || {}))
          if (value != null && (typeof value !== "number" || value < 0 || value > 30)) errors.push(`${label}: relaxation for ${key} must be a number of years or null.`);
        const level = post.qualification?.level;
        if (isBlank(level)) warnings.push(`${label}: no qualification level, so the eligibility check can't judge education.`);
        else if (!LEVELS[level]) errors.push(`${label}: qualification level "${level}" is not one of the allowed values.`);
        if (post.gender != null && !["any", "male", "female"].includes(post.gender)) errors.push(`${label}: gender must be any, male or female.`);
        if (post.otherConditions != null && !Array.isArray(post.otherConditions)) errors.push(`${label}: otherConditions must be a list.`);
      });
      const sum = posts.reduce((total, post) => total + (Number.isInteger(post?.vacancies) ? post.vacancies : 0), 0);
      if (Number.isInteger(data.totalVacancies) && posts.every((post) => Number.isInteger(post?.vacancies)) && sum !== data.totalVacancies)
        warnings.push(`Post vacancies add up to ${sum}, but the total is ${data.totalVacancies}.`);
    }
    if (data) checkUploads(data.uploads, errors, warnings);
    if (!markdown) errors.push("Couldn't find the article. The answer must include a ```markdown block.");
    const document = markdownToDocument(markdown);
    const headings = document.filter((node) => node.type === "h2").map(nodeText);
    headings.filter((heading) => !SECTIONS.includes(heading)).forEach((heading) => warnings.push(`Unexpected section "${heading}". Allowed sections: ${SECTIONS.join(", ")}.`));
    if (markdown && !headings.includes("Overview")) warnings.push("The article has no Overview section.");
    if (markdown && !headings.includes("How to Apply")) warnings.push("The article has no How to Apply section.");
    return { data, markdown, document, errors, warnings };
  }

  // ---------- 4. Build the API payload ----------
  const normal = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  function matchBoard(data, boards = []) {
    const wanted = [data?.board, data?.organization].map(normal).filter(Boolean);
    return boards.find((board) => wanted.some((value) => value === normal(board.name) || value === normal(board.slug))) || null;
  }
  function overviewText(markdown) {
    const match = String(markdown || "").match(/^##\s+Overview\s*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
    return (match ? match[1] : "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_#>|`]/g, "").replace(/\s+/g, " ").trim().slice(0, 2000);
  }
  const toNumber = (value) => (Number.isFinite(value) ? value : null);
  const toDate = (value) => (isBlank(value) ? null : value);
  function toJobPayload(data, markdown, document, { boardId = "" } = {}) {
    const posts = (data.posts || []).map((post) => ({
      name: String(post.name || "").trim(),
      vacancies: toNumber(post.vacancies),
      age: { min: toNumber(post.age?.min), max: toNumber(post.age?.max), cutoffDate: toDate(post.age?.cutoffDate) },
      relaxationYears: Object.fromEntries(["OBC", "SC", "ST", "EWS", "PwD", "ExServicemen"].map((key) => [key, toNumber(post.relaxationYears?.[key])])),
      qualification: { level: isBlank(post.qualification?.level) ? null : post.qualification.level, detail: isBlank(post.qualification?.detail) ? null : String(post.qualification.detail) },
      gender: ["male", "female"].includes(post.gender) ? post.gender : "any",
      domicileRequired: isBlank(post.domicileRequired) ? null : String(post.domicileRequired),
      otherConditions: (Array.isArray(post.otherConditions) ? post.otherConditions : []).filter((item) => !isBlank(item)).map(String),
    }));
    const mins = posts.map((post) => post.age.min).filter((value) => value != null);
    const maxes = posts.map((post) => post.age.max).filter((value) => value != null);
    const details = [...new Set(posts.map((post) => post.qualification.detail).filter(Boolean))];
    const dates = data.dates || {};
    const links = data.links || {};
    return {
      formatVersion: 2,
      title: String(data.title || "").trim(),
      organization: String(data.organization || "").trim(),
      board: boardId || "",
      category: isBlank(data.category) ? "" : String(data.category),
      tags: [...new Set([data.boardType, data.board].filter((value) => !isBlank(value)).map(String))],
      location: isBlank(data.location) ? "" : String(data.location),
      advertisementNumber: isBlank(data.advertisementNumber) ? "" : String(data.advertisementNumber),
      vacancyCount: toNumber(data.totalVacancies),
      applicationStartDate: toDate(dates.applyStart),
      applicationDeadline: toDate(dates.applyEnd),
      feeLastDate: toDate(dates.feeLastDate),
      examDate: toDate(dates.exam),
      officialNotificationUrl: isBlank(links.notification) ? "" : links.notification,
      officialApplyUrl: isBlank(links.apply) ? "" : links.apply,
      officialWebsite: isBlank(links.website) ? "" : links.website,
      posts,
      qualification: details.join("; ").slice(0, 500),
      ageMin: mins.length ? Math.min(...mins) : null,
      ageMax: maxes.length ? Math.max(...maxes) : null,
      ageCutoffDate: posts.find((post) => post.age.cutoffDate)?.age.cutoffDate || null,
      description: overviewText(markdown),
      article: markdown,
      articleData: data,
      contentDocument: document,
    };
  }
  function jobToAnswer(job) {
    if (!job?.articleData || !job.article) return "";
    return "```json\n" + JSON.stringify(job.articleData, null, 2) + "\n```\n\n```markdown\n" + job.article + "\n```";
  }

  // ---------- Files the form asks for (photo, signature, documents) ----------
  // "uploads" holds only what the notice states. Each one opens the file tool that makes it, already set up.
  const UPLOAD_TYPES = ["photo", "signature", "thumb", "declaration", "document"];
  const UPLOAD_NUMBERS = ["widthPx", "heightPx", "widthCm", "heightCm", "minKb", "maxKb"];
  const positive = (value) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
  function cleanUploads(list) {
    return (Array.isArray(list) ? list : []).filter((item) => item && UPLOAD_TYPES.includes(item.type)).slice(0, 12).map((item) => ({
      type: item.type,
      name: isBlank(item.name) ? "" : String(item.name).slice(0, 120),
      format: ["jpg", "png", "pdf"].includes(item.format) ? item.format : null,
      ...Object.fromEntries(UPLOAD_NUMBERS.map((key) => [key, positive(item[key])])),
      nameAndDate: item.nameAndDate === true,
      note: isBlank(item.note) ? "" : String(item.note).slice(0, 300),
    }));
  }
  function checkUploads(list, errors, warnings) {
    if (list == null) { warnings.push("No photo or signature sizes (\"uploads\"). The job page will tell candidates to look in the notice."); return; }
    if (!Array.isArray(list)) { errors.push("uploads must be a list."); return; }
    list.forEach((item, index) => {
      const label = `Upload ${index + 1}${item?.name ? ` (${item.name})` : ""}`;
      if (!item || typeof item !== "object") { errors.push(`${label} is not an object.`); return; }
      if (!UPLOAD_TYPES.includes(item.type)) errors.push(`${label}: type must be one of ${UPLOAD_TYPES.join(", ")}.`);
      for (const key of UPLOAD_NUMBERS) if (item[key] != null && positive(item[key]) == null) errors.push(`${label}: ${key} must be a number above 0, or null.`);
      if (item.minKb != null && item.maxKb != null && item.minKb > item.maxKb) errors.push(`${label}: minKb is above maxKb.`);
      if ((item.widthPx == null) !== (item.heightPx == null) || (item.widthCm == null) !== (item.heightCm == null)) warnings.push(`${label}: only one of width and height is given.`);
    });
  }
  // The tool and its address settings for one upload. Centimetres become pixels at 300 DPI, a common print size.
  function uploadTool(upload, jobSlug = "") {
    const query = new URLSearchParams();
    const set = (key, value) => { if (value != null && value !== "") query.set(key, String(value)); };
    let tool;
    if (upload.type === "document" && upload.format !== "pdf") {
      tool = "resize-image";
      set("max", upload.maxKb);
    } else if (upload.format === "pdf") {
      tool = upload.maxKb ? "compress-pdf" : "merge-pdf";
      set("max", upload.maxKb);
    } else {
      tool = upload.type === "photo" && upload.nameAndDate ? "photo-name-date" : "photo-resize";
      if (tool === "photo-resize") set("kind", upload.type === "declaration" ? "signature" : upload.type);
      const pixels = upload.widthPx && upload.heightPx;
      const centimetres = !pixels && upload.widthCm && upload.heightCm;
      set("w", pixels ? upload.widthPx : centimetres ? Math.round(upload.widthCm / 2.54 * 300) : null);
      set("h", pixels ? upload.heightPx : centimetres ? Math.round(upload.heightCm / 2.54 * 300) : null);
      if (centimetres && tool === "photo-resize") set("dpi", 300);
      set("min", upload.minKb);
      set("max", upload.maxKb);
    }
    if (/^[a-z0-9-]+$/i.test(jobSlug)) set("job", jobSlug);
    return { tool, href: `/tools/${tool}/${String(query) ? `?${query}` : ""}` };
  }
  // "200 × 230 px · 20–50 KB · JPG": only what is known.
  function uploadRule(upload) {
    const size = upload.widthPx && upload.heightPx ? `${upload.widthPx} × ${upload.heightPx} px` : upload.widthCm && upload.heightCm ? `${upload.widthCm} × ${upload.heightCm} cm` : "";
    const weight = upload.minKb && upload.maxKb ? `${upload.minKb}–${upload.maxKb} KB` : upload.maxKb ? `≤ ${upload.maxKb} KB` : upload.minKb ? `≥ ${upload.minKb} KB` : "";
    return [size, weight, upload.format ? upload.format.toUpperCase() : ""].filter(Boolean).join(" · ");
  }

  // ---------- 5. Eligibility ----------
  // <eligibility> This block is copied verbatim into backend/src/services/eligibility.js
  // (job-format.test.js fails if the two copies differ).
  const LEVELS = {
    BELOW_10TH: { label: "Below 10th", rank: 0 },
    CLASS_10: { label: "10th / Matriculation", rank: 1 },
    CLASS_12: { label: "12th / Higher Secondary", rank: 2 },
    ITI: { label: "ITI", rank: 2, specific: true },
    CERTIFICATE: { label: "Certificate", rank: 2, specific: true },
    DIPLOMA: { label: "Diploma", rank: 3, specific: true },
    ADVANCED_DIPLOMA: { label: "Advanced Diploma", rank: 3, specific: true },
    BACHELORS: { label: "Bachelor's degree", rank: 4 },
    PROFESSIONAL: { label: "Professional degree", rank: 4, specific: true },
    PG_DIPLOMA: { label: "Postgraduate Diploma", rank: 5, specific: true },
    MASTERS: { label: "Master's degree", rank: 5 },
    DOCTORAL: { label: "PhD", rank: 6 },
    OTHER: { label: "Other qualification", rank: null },
  };
  const RESERVATION = ["General", "OBC", "SC", "ST", "EWS"];
  function ageOn(dateOfBirth, onDate) {
    const dob = new Date(dateOfBirth), at = new Date(onDate);
    if (Number.isNaN(dob.getTime()) || Number.isNaN(at.getTime())) return null;
    let age = at.getUTCFullYear() - dob.getUTCFullYear();
    if (at.getUTCMonth() < dob.getUTCMonth() || (at.getUTCMonth() === dob.getUTCMonth() && at.getUTCDate() < dob.getUTCDate())) age--;
    return age;
  }
  // candidate: { dateOfBirth, reservation: General|OBC|SC|ST|EWS, pwd, exServiceman, gender: female|male|other, qualificationLevel }
  // Returns status "eligible" (no failed rule; "checks" may still list conditions to confirm),
  // "not_eligible" (a rule clearly fails) or "incomplete" (details are missing to judge).
  function evaluatePost(post, candidate, job = {}) {
    const fails = [], checks = [], passes = [];
    const age = post.age || {};
    if (age.min != null || age.max != null) {
      const cutoff = age.cutoffDate || job.applicationDeadline || new Date().toISOString();
      const years = candidate.dateOfBirth ? ageOn(candidate.dateOfBirth, cutoff) : null;
      if (years == null) checks.push("Add your date of birth to check the age limit.");
      else {
        const relax = post.relaxationYears || {};
        const category = RESERVATION.includes(candidate.reservation) && candidate.reservation !== "General" ? candidate.reservation : null;
        const extra = (category && Number(relax[category]) || 0) + (candidate.pwd && Number(relax.PwD) || 0);
        const max = age.max != null ? age.max + extra : null;
        const on = String(cutoff).slice(0, 10);
        if (age.min != null && years < age.min) fails.push(`You are ${years} on ${on}; the minimum age is ${age.min}.`);
        else if (max != null && years > max) {
          const message = `You are ${years} on ${on}; the maximum age is ${max}${extra ? ` including ${extra} years' relaxation` : ""}.`;
          if (candidate.exServiceman && relax.ExServicemen != null) checks.push(`${message} Ex-servicemen relaxation (${relax.ExServicemen} years, per the notice's rules) may still make you eligible.`);
          else fails.push(message);
        } else passes.push(`Age ${years} on ${on} is within ${age.min ?? "any"}–${max ?? "any"}${extra ? ` (includes ${extra} years' relaxation)` : ""}.`);
        if (category && relax[category] == null)
          checks.push(`The notice data has no age relaxation listed for ${category}; check the notification.`);
      }
    }
    const required = post.qualification?.level;
    if (required && LEVELS[required]) {
      const need = LEVELS[required], have = LEVELS[candidate.qualificationLevel];
      if (!have) checks.push(`Requires ${need.label}${post.qualification.detail ? `: ${post.qualification.detail}` : ""}. Add your highest qualification to check.`);
      else if (candidate.qualificationLevel === required || (!need.specific && need.rank != null && have.rank != null && have.rank > need.rank))
        passes.push(`Education level meets ${need.label}.`);
      else if (need.rank != null && have.rank != null && have.rank < need.rank)
        fails.push(`Requires ${need.label}; your highest qualification is ${have.label}.`);
      else checks.push(`Requires ${need.label}; check whether your qualification is accepted.`);
      if (post.qualification.detail && !fails.length) checks.push(`Required qualification: ${post.qualification.detail}`);
    } else if (post.qualification?.detail) checks.push(`Required qualification: ${post.qualification.detail}`);
    if (post.gender && post.gender !== "any") {
      if (candidate.gender && candidate.gender !== post.gender) fails.push(`Only ${post.gender} candidates may apply.`);
      else if (!candidate.gender) checks.push(`Only ${post.gender} candidates may apply.`);
    }
    if (post.domicileRequired) checks.push(`Must be a resident of ${post.domicileRequired}.`);
    (post.otherConditions || []).forEach((item) => checks.push(item));
    const status = fails.length ? "not_eligible" : checks.some((item) => /^Add your/.test(item)) ? "incomplete" : "eligible";
    return { status, fails, checks, passes };
  }
  // </eligibility>

  return { SECTIONS, LEVELS, RESERVATION, extractBlocks, markdownToDocument, parseAnswer, matchBoard, overviewText, toJobPayload, jobToAnswer, cleanUploads, uploadTool, uploadRule, ageOn, evaluatePost };
});
