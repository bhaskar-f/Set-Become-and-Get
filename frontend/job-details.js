(() => {
  const jobDetailPath = window.location.pathname.replace(/\/+$/, "");
  if (!jobDetailPath.startsWith("/jobs/")) return;
  const root = document.querySelector("#jobDetailRoot");
  if (!root) return;
  const i18n = window.SetBGetI18n;
  const t = (key, values) => i18n?.t(key, values) ?? key;
  const formatNumber = (value) => i18n?.formatNumber(value) ?? String(value);
  const apiError = (error, fallbackKey) => {
    if (error?.code || error?.status) {
      const key = i18n?.errorKey(error);
      const translated = key ? t(key) : key;
      if (translated && translated !== key) return translated;
    }
    return error?.message || t(fallbackKey);
  };
  document.addEventListener("setbget:localechange", () => window.location.reload());
  const API_BASE = window.JPEDIA_CONFIG?.API_BASE_URL || window.JINFO_API_BASE || `${window.location.origin}/api`;
  const STATUSES = [
    "NOT_APPLIED",
    "APPLIED",
    "ADMIT_CARD",
    "EXAM_SCHEDULED",
    "EXAM_COMPLETED",
    "RESULT",
    "INTERVIEW",
    "SELECTED",
    "REJECTED",
  ];
  const STATUS_KEYS = {
    NOT_APPLIED: "statusNotApplied", APPLIED: "statusApplied", ADMIT_CARD: "statusAdmitCard",
    EXAM_SCHEDULED: "statusExamScheduled", EXAM_COMPLETED: "statusExamCompleted",
    RESULT: "statusResult", INTERVIEW: "statusInterview", SELECTED: "statusSelected", REJECTED: "statusRejected",
  };
  const translateStatus = (status) => t(`jobDetails.${STATUS_KEYS[status] || "statusNotApplied"}`);
  let user = null;
  let liveMessage = null;
  const el = (tag, cls = "", text) => {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (text !== undefined) item.textContent = text;
    return item;
  };
  const api = async (path, options = {}) => {
    const response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) {
      const error = new Error(
        result.error?.message || t("errors.requestFailed"),
      );
      error.status = response.status;
      error.code = result.error?.code;
      throw error;
    }
    return result.data;
  };
  const exists = (value) =>
    value !== undefined &&
    value !== null &&
    value !== "" &&
    (!Array.isArray(value) || value.length > 0);
  const text = (value) =>
    Array.isArray(value)
      ? value.map(text).filter(Boolean).join(", ")
      : value && typeof value === "object"
        ? Object.entries(value)
            .filter(([, v]) => exists(v))
            .map(([key, v]) => `${key}: ${text(v)}`)
            .join(" · ")
        : typeof value === "number" && Number.isFinite(value)
          ? formatNumber(value)
          : String(value ?? "");
  const date = (value) => {
    if (!value) return "";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? ""
      : i18n?.formatDate(parsed, {
          day: "numeric",
          month: "long",
          year: "numeric",
        }) || parsed.toLocaleDateString(undefined, {
          day: "numeric", month: "long", year: "numeric",
        });
  };
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Clipboard permission can be blocked; try the older copy command.
      const input = el("textarea");
      input.value = text;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      try {
        return document.execCommand("copy");
      } catch {
        return false;
      } finally {
        input.remove();
      }
    }
  }
  function safeUrl(value) {
    if (
      typeof value !== "string" ||
      !value.trim() ||
      !/^https?:\/\//i.test(value.trim())
    )
      return null;
    try {
      const url = new URL(value.trim());
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        return null;
      return url.href;
    } catch {
      return null;
    }
  }
  function link(label, value) {
    const href = safeUrl(value);
    if (!href) return null;
    const anchor = el("a", "job-detail-link", label);
    anchor.href = value.trim();
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
  }
  function section(parent, title) {
    const item = el("section", "job-detail-section");
    item.append(el("h2", "", title));
    parent.append(item);
    return item;
  }
  function field(parent, label, value) {
    if (!exists(value)) return;
    const row = el("div", "job-detail-field");
    row.append(el("dt", "", label), el("dd", "", text(value)));
    parent.append(row);
  }
  function listSection(parent, title, items) {
    if (!Array.isArray(items) || !items.length) return;
    const group = section(parent, title);
    const list = el("ul", "job-detail-list");
    items.forEach((resource) => {
      if (!resource || typeof resource !== "object") return;
      const row = el("li");
      row.append(el("strong", "", resource.title || t("jobDetails.resource")));
      const year =
        resource.year || ((resource.exam || "").match(/\b20\d{2}\b/) || [])[0];
      const meta = [
        year ? t("jobDetails.year", { year }) : "",
        resource.type ? `${t("jobDetails.type")}: ${resource.type.replaceAll("_", " ")}` : "",
        resource.exam && !year ? resource.exam : "",
      ].filter(Boolean);
      if (meta.length)
        row.append(el("span", "job-resource-meta", meta.join(" · ")));
      if (resource.description) row.append(el("p", "", resource.description));
      const uploaded =
        resource.sourceType === "UPLOAD" || Boolean(resource.cloudinaryUrl);
      const fileKind = (resource.mimeType || "").includes("pdf")
        ? t("jobDetails.pdf")
        : (resource.mimeType || "").startsWith("image/")
          ? t("jobDetails.image")
          : t("jobDetails.file");
      const label = uploaded
        ? `${fileKind} · ${resource.accessMode === "DOWNLOAD" ? t("jobDetails.download") : t("jobDetails.openInBrowser")}`
        : resource.youtubeUrl
          ? t("jobDetails.watchVideoOpen")
          : t("jobDetails.externalLinkOpen");
      const open = link(
        label,
        resource.externalUrl ||
          resource.url ||
          resource.cloudinaryUrl ||
          resource.youtubeUrl,
      );
      if (open) row.append(open);
      list.append(row);
    });
    if (list.children.length) group.append(list);
    else group.remove();
  }
  function showSignIn(message, capabilityKey) {
    message.replaceChildren(el("span", "", t("jobDetails.signInCapability", { capability: t(capabilityKey) }) + " "));
    const signIn = el("a", "", t("jobDetails.signIn"));
    signIn.href = `/?auth=login&returnTo=${encodeURIComponent(window.location.pathname)}`;
    message.append(signIn);
  }
  async function currentUser() {
    try {
      return (await api("/users/me")).user;
    } catch (error) {
      if (error.status !== 401) return null;
      try {
        await api("/auth/refresh", { method: "POST" });
        return (await api("/users/me")).user;
      } catch {
        return null;
      }
    }
  }
  function setAppDate(input, value) {
    if (!value) return;
    const dateValue = new Date(value);
    if (!Number.isNaN(dateValue.getTime()))
      input.value = new Date(
        dateValue.getTime() - dateValue.getTimezoneOffset() * 60000,
      )
        .toISOString()
        .slice(0, 16);
  }
  function addApplicationForm(host, jobId, existing, onSaved) {
    host.replaceChildren();
    const form = el("form", "job-tracker-form");
    const statusLabel = el("label", "job-detail-control");
    statusLabel.append(el("span", "", t("jobDetails.applicationStatus")));
    const status = el("select");
    status.name = "status";
    STATUSES.forEach((value) => {
      const option = el("option", "", translateStatus(value));
      option.value = value;
      option.selected = value === (existing?.status || "NOT_APPLIED");
      status.append(option);
    });
    statusLabel.append(status);
    form.append(statusLabel);
    for (const [label, name] of [
      [t("jobDetails.appliedAt"), "appliedAt"],
      [t("jobDetails.examDate"), "examDate"],
      [t("jobDetails.reminder"), "reminderDate"],
    ]) {
      const wrapper = el("label", "job-detail-control");
      wrapper.append(el("span", "", label));
      const input = el("input");
      input.type = "datetime-local";
      input.name = name;
      setAppDate(input, existing?.[name]);
      wrapper.append(input);
      form.append(wrapper);
    }
    for (const [label, name] of [
      [t("jobDetails.result"), "result"],
      [t("jobDetails.notes"), "notes"],
    ]) {
      const wrapper = el("label", "job-detail-control");
      wrapper.append(el("span", "", label));
      const input = name === "notes" ? el("textarea") : el("input");
      input.name = name;
      if (existing?.[name]) input.value = existing[name];
      wrapper.append(input);
      form.append(wrapper);
    }
    const feedback = el("p", "job-detail-message");
    const submit = el(
      "button",
      "job-detail-button is-primary",
      existing ? t("jobDetails.saveApplication") : t("jobDetails.trackApplication"),
    );
    submit.type = "submit";
    form.append(submit, feedback);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      submit.disabled = true;
      submit.textContent = t("jobDetails.saving");
      feedback.textContent = "";
      const values = Object.fromEntries(new FormData(form));
      const payload = {
        status: values.status,
        result: values.result,
        notes: values.notes,
      };
      for (const name of ["appliedAt", "examDate", "reminderDate"])
        if (values[name]) payload[name] = new Date(values[name]).toISOString();
      try {
        const saved = existing
          ? await api(`/applications/${existing._id}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            })
          : await api("/applications", {
              method: "POST",
              body: JSON.stringify({ job: jobId, ...payload }),
            });
        onSaved(saved);
      } catch (error) {
        feedback.textContent = error.status === 401
          ? t("jobDetails.signInTrackError")
          : apiError(error, "errors.requestFailed");
      } finally {
        submit.disabled = false;
        if (submit.textContent === t("jobDetails.saving"))
          submit.textContent = existing
            ? t("jobDetails.saveApplication")
            : t("jobDetails.trackApplication");
      }
    });
    host.append(form);
  }
  function renderApplicationSummary(host, application, onEdit) {
    host.replaceChildren();
    if (!application) return;
    const summary = el("div", "job-tracker-summary");
    const details = el("dl", "job-detail-meta job-tracker-summary-fields");
    for (const [label, name] of [
      [t("jobDetails.status"), "status"],
      [t("jobDetails.appliedAt"), "appliedAt"],
      [t("jobDetails.examDate"), "examDate"],
      [t("jobDetails.reminder"), "reminderDate"],
      [t("jobDetails.result"), "result"],
      [t("jobDetails.notes"), "notes"],
    ]) {
      let value = application[name];
      if (["appliedAt", "examDate", "reminderDate"].includes(name))
        value = date(value);
      if (name === "status" && value)
        value = translateStatus(value);
      field(details, label, value);
    }
    summary.append(details);
    const edit = el("button", "job-detail-button", t("jobDetails.editApplication"));
    edit.type = "button";
    edit.addEventListener("click", onEdit);
    summary.append(edit);
    host.append(summary);
  }
  function loadingPage() {
    document.body.classList.add("job-details-shell");
    document.body.classList.add("public-mobile-shell");
    root.hidden = false;
    const publicHeader = document.querySelector("body > .site-header");
    if (publicHeader && root.previousElementSibling !== publicHeader)
      publicHeader.after(root);
    const account = document.querySelector("#loginBtn");
    if (account) {
      const label = el("span", "", t("navigation.signIn"));
      label.dataset.i18n = "navigation.signIn";
      account.replaceChildren(icon("account", "home-account-icon"), label);
      account.dataset.i18nAriaLabel = "navigation.signIn";
      account.setAttribute("aria-label", t("navigation.signIn"));
    }
    const mobileNav = document.querySelector("#mobileBottomNav");
    const items = [
      ["navigation.home", "/", "home"],
      ["navigation.jobs", "/jobs", "work"],
      ["navigation.tools", "/tools/", "document"],
      ["navigation.communities", "/communities", "people"],
      ["navigation.services", "/services", "list"],
    ];
    if (mobileNav)
      mobileNav.replaceChildren(
        ...items.map(([label, href, symbol]) => {
          const item = el(
            "a",
            `mobile-bottom-nav-link${label === "navigation.jobs" ? " is-active" : ""}`,
          );
          item.href = href;
          if (label === "navigation.jobs") item.setAttribute("aria-current", "page");
          const text = el("span", "", t(label)); text.dataset.i18n = label;
          item.append(icon(symbol), text);
          return item;
        }),
      );
    const page = el("div", "job-details-page");
    const main = el("main", "job-details-main");
    main.append(window.SetBGetLoader(t("jobDetails.loading"), 2));
    page.append(main);
    root.replaceChildren(page);
    return { page, main };
  }
  // Eligibility check for job format v2 posts. Works without signing in;
  // signed-in users get their date of birth and education prefilled.
  function renderEligibilityCheck(parent, job, currentUser) {
    const F = window.SetBGetJobFormat;
    const posts = (job.posts || []).filter((post) => post?.name);
    if (!F || !posts.length) return;
    const STORAGE_KEY = "setbget.eligibility";
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch { saved = {}; }
    const fromProfile = {
      dateOfBirth: currentUser?.dateOfBirth ? String(currentUser.dateOfBirth).slice(0, 10) : "",
      qualificationLevel: currentUser?.preferences?.education?.level || "",
      ...(currentUser?.preferences?.eligibility || {}),
    };
    const candidate = {
      dateOfBirth: fromProfile.dateOfBirth || saved.dateOfBirth || "",
      reservation: fromProfile.reservation || saved.reservation || "",
      gender: fromProfile.gender || saved.gender || "",
      pwd: Boolean(fromProfile.pwd ?? saved.pwd),
      exServiceman: Boolean(fromProfile.exServiceman ?? saved.exServiceman),
      qualificationLevel: fromProfile.qualificationLevel || saved.qualificationLevel || "",
    };
    const box = section(parent, t("jobDetails.eligibilityTitle"));
    box.classList.add("job-eligibility");
    box.append(el("p", "job-detail-muted", t("jobDetails.eligibilityIntro")));
    const form = el("form", "job-eligibility-form");
    const fields = el("div", "job-eligibility-fields");
    const field = (labelKey, control) => {
      const label = el("label", "tool-field");
      label.append(el("span", "", t(labelKey)), control);
      fields.append(label);
      return control;
    };
    const dob = field("jobDetails.eligibilityDob", el("input"));
    dob.type = "date";
    dob.value = candidate.dateOfBirth;
    dob.max = new Date().toISOString().slice(0, 10);
    const level = field("jobDetails.eligibilityQualification", el("select"));
    level.append(new Option(t("jobDetails.eligibilitySelect"), ""));
    Object.entries(F.LEVELS).forEach(([id, info]) => level.append(new Option(info.label, id)));
    level.value = candidate.qualificationLevel;
    form.append(fields);
    // Pill chips, as in the paper tools. Single-choice groups can be cleared by tapping again.
    const chipGroup = (labelKey, options, selected, multiple = false) => {
      const group = el("div", "job-eligibility-group");
      group.setAttribute("role", "group");
      const label = el("span", "tool-result-label", t(labelKey));
      label.id = `eligibility-${labelKey.split(".").pop()}`;
      group.setAttribute("aria-labelledby", label.id);
      const chips = el("div", "tool-chips");
      const buttons = options.map(([value, text]) => {
        const chip = el("button", "tool-chip", text);
        chip.type = "button";
        chip.dataset.value = value;
        chip.setAttribute("aria-pressed", String(multiple ? Boolean(selected[value]) : selected === value));
        chip.addEventListener("click", () => {
          const pressed = chip.getAttribute("aria-pressed") === "true";
          if (!multiple) buttons.forEach((other) => other.setAttribute("aria-pressed", "false"));
          chip.setAttribute("aria-pressed", String(!pressed));
          update();
        });
        chips.append(chip);
        return chip;
      });
      group.append(label, chips);
      form.append(group);
      return {
        value: () => buttons.find((chip) => chip.getAttribute("aria-pressed") === "true")?.dataset.value || "",
        pressed: (value) => buttons.find((chip) => chip.dataset.value === value)?.getAttribute("aria-pressed") === "true",
      };
    };
    const reservation = chipGroup("jobDetails.eligibilityCategory", F.RESERVATION.map((value) => [value, value === "General" ? t("jobDetails.categoryGeneral") : value]), candidate.reservation);
    const gender = chipGroup("jobDetails.eligibilityGender", [["female", t("jobDetails.genderFemale")], ["male", t("jobDetails.genderMale")], ["other", t("jobDetails.genderOther")]], candidate.gender);
    const extras = chipGroup("jobDetails.eligibilityAlsoMe", [["pwd", t("jobDetails.eligibilityPwd")], ["exServiceman", t("jobDetails.eligibilityExServiceman")]], { pwd: candidate.pwd, exServiceman: candidate.exServiceman }, true);
    const summary = el("p", "job-eligibility-summary");
    summary.setAttribute("aria-live", "polite");
    const results = el("ol", "job-eligibility-results");
    box.append(form, summary, results, el("p", "job-detail-muted job-eligibility-note", t("jobDetails.eligibilityDisclaimer")));
    const STAMP = {
      eligible: ["is-ink", "jobDetails.eligibilityEligible"],
      not_eligible: ["", "jobDetails.eligibilityNotEligible"],
      incomplete: ["is-pencil", "jobDetails.eligibilityIncomplete"],
    };
    const previous = new Map();
    function update() {
      const values = { dateOfBirth: dob.value, reservation: reservation.value(), gender: gender.value(), pwd: extras.pressed("pwd"), exServiceman: extras.pressed("exServiceman"), qualificationLevel: level.value };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(values)); } catch { /* storage unavailable */ }
      const outcomes = posts.map((post) => ({ post, outcome: F.evaluatePost(post, values, job) }));
      const eligible = outcomes.filter(({ outcome }) => outcome.status === "eligible").length;
      summary.replaceChildren();
      if (!values.dateOfBirth || !values.qualificationLevel) summary.append(el("span", "", t("jobDetails.eligibilityNeedDetails", { total: formatNumber(posts.length) })));
      else {
        const count = el("strong", eligible ? "" : "is-none", formatNumber(eligible));
        summary.append(count, el("span", "", t("jobDetails.eligibilitySummary", { total: formatNumber(posts.length) })));
      }
      results.replaceChildren();
      outcomes.forEach(({ post, outcome }, index) => {
        const [stampClass, labelKey] = STAMP[outcome.status];
        const item = el("li", "job-eligibility-post");
        const head = el("div", "job-eligibility-head");
        const title = el("div", "job-eligibility-title");
        title.append(el("h3", "", post.name));
        if (post.vacancies != null) title.append(el("span", "job-detail-muted", `${t("jobDetails.vacancies")}: ${formatNumber(post.vacancies)}`));
        const stamp = el("span", `paper-stamp job-eligibility-stamp ${stampClass}`.trim(), t(labelKey));
        if (previous.get(index) === outcome.status) stamp.classList.add("is-settled");
        previous.set(index, outcome.status);
        head.append(title, stamp);
        item.append(head);
        const lines = [...outcome.fails.map((text) => ["is-fail", text]), ...outcome.passes.map((text) => ["", text])];
        if (lines.length) {
          const reasons = el("ul", "job-eligibility-reasons");
          lines.forEach(([cls, text]) => reasons.append(el("li", cls, text)));
          item.append(reasons);
        }
        if (outcome.checks.length) {
          item.append(el("p", "tool-result-label job-eligibility-subhead", t("jobDetails.eligibilityAlsoCheck")));
          const checks = el("ul", "job-eligibility-checks");
          outcome.checks.forEach((text) => checks.append(el("li", "", text)));
          item.append(checks);
        }
        results.append(item);
      });
    }
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", (event) => { event.preventDefault(); update(); });
    update();
  }
  // The photo, signature and documents the form asks for. Each opens the file tool with the notice's sizes filled in.
  function renderFormKit(parent, job) {
    const F = window.SetBGetJobFormat;
    if (!F?.uploadTool) return;
    const uploads = F.cleanUploads(job.uploads);
    const box = section(parent, t("jobDetails.kitTitle"));
    box.classList.add("job-form-kit");
    box.append(el("p", "job-detail-muted", t(uploads.length ? "jobDetails.kitIntro" : "jobDetails.kitNoSizes")));
    const list = el("ol", "job-form-kit-list");
    const items = uploads.length ? uploads : F.cleanUploads([{ type: "photo" }, { type: "signature" }, { type: "document", format: "pdf" }]);
    items.forEach((upload) => {
      const row = el("li");
      const text = el("div", "job-form-kit-text");
      const typeName = t(`jobDetails.kit_${upload.type}`);
      text.append(el("h3", "", upload.name || typeName));
      const rule = F.uploadRule(upload);
      if (uploads.length) text.append(el("p", "job-form-kit-rule", rule || t("jobDetails.kitNoRule")));
      if (upload.nameAndDate) text.append(el("p", "job-detail-muted", t("jobDetails.kitNameDate")));
      if (upload.note) text.append(el("p", "job-detail-muted", upload.note));
      const open = el("a", "tool-chip job-form-kit-open", t("jobDetails.kitMake"));
      open.href = F.uploadTool(upload, job.slug).href;
      open.setAttribute("aria-label", `${t("jobDetails.kitMake")}: ${upload.name || typeName}`);
      row.append(text, open);
      list.append(row);
    });
    box.append(list, el("p", "job-detail-muted", t("jobDetails.kitPrivacy")));
  }
  // Splits the article's "How to Apply" section out so it can sit with the video.
  function splitHowToApply(nodes) {
    const text = (node) => (node?.text || "") + (node?.content || []).map(text).join("");
    const start = nodes.findIndex((node) => node.type === "h2" && /^how to apply$/i.test(text(node).trim()));
    if (start < 0) return { article: nodes, steps: [] };
    let end = nodes.findIndex((node, index) => index > start && node.type === "h2");
    if (end < 0) end = nodes.length;
    return { article: [...nodes.slice(0, start), ...nodes.slice(end)], steps: nodes.slice(start + 1, end) };
  }
  function renderHowToApply(parent, job, steps) {
    const videoId = window.JInfoYouTubeVideoId?.(job.howToApplyYoutubeUrl) || null;
    if (!videoId && !steps.length) return;
    const group = section(parent, t("jobDetails.howToApply"));
    group.classList.add("job-how-to-apply");
    if (videoId) {
      const frame = el("div", "job-detail-video-frame");
      const iframe = el("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}`;
      iframe.title = `${t("jobDetails.howToApplyFor")} ${job.title || t("jobDetails.fallbackTitle")}`;
      iframe.loading = "lazy";
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      frame.append(iframe);
      group.append(frame, el("p", "job-detail-video-note", t("jobDetails.videoGuidance")));
    }
    if (steps.length && window.JInfoJobContent) group.append(window.JInfoJobContent.renderDocument(steps, { className: "job-document job-how-to-apply-steps" }));
  }
  async function start() {
    await i18n?.ready;
    const { page, main } = loadingPage();
    const crumbs = el("nav", "job-breadcrumbs");
    crumbs.setAttribute("aria-label", t("jobDetails.breadcrumb"));
    const home = el("a", "", t("navigation.home"));
    home.href = "/";
    const jobs = el("a", "", t("navigation.jobs"));
    jobs.href = "/jobs";
    crumbs.append(home, el("span", "job-breadcrumb-separator", "→"), jobs);
    main.replaceChildren(
      crumbs,
      window.SetBGetLoader(t("jobDetails.loading"), 2),
    );
    const content = el("div", "job-details-content");
    main.append(content);
    const routeMatch = jobDetailPath.match(/^\/jobs\/([^/]+)$/);
    if (!routeMatch) {
      main.replaceChildren(crumbs, content);
      content.replaceChildren(el("h1", "job-detail-error", t("jobDetails.notFound")));
      return;
    }
    let job;
    try {
      const jobIdentifier = decodeURIComponent(routeMatch[1]);
      job = await api(`/jobs/public/${encodeURIComponent(jobIdentifier)}`);
    } catch (error) {
      main.replaceChildren(crumbs, content);
      content.replaceChildren(
        el(
          "h1",
          "job-detail-error",
          error.status === 404
            ? apiError(error, "jobDetails.notFound")
            : error.status === 410
              ? t("jobDetails.noLongerAvailable")
              : t("jobDetails.loadFailed"),
        ),
      );
      return;
    }
    if (!job?._id) {
      main.replaceChildren(crumbs, content);
      content.replaceChildren(el("h1", "job-detail-error", t("jobDetails.notFound")));
      return;
    }
    const canonical = `https://www.setbget.in/jobs/${encodeURIComponent(job.slug || job._id)}`;
    const metaDescription = String(job.description || `${job.title || t("jobDetails.fallbackTitle")}${job.organization ? ` at ${job.organization}` : ""}. ${t("jobDetails.metaDescription")}`).replace(/\s+/g, " ").slice(0, 300);
    document.title = `${job.title || t("jobDetails.fallbackTitle")}${job.organization ? ` at ${job.organization}` : ""} | Set Become Get`;
    const setMeta = (selector, attr, value, tag, key, keyValue) => {
      let node = document.head.querySelector(selector);
      if (!node) { node = document.createElement(tag); node.setAttribute(key, keyValue); document.head.append(node); }
      node.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', "content", metaDescription, "meta", "name", "description");
    setMeta('link[rel="canonical"]', "href", canonical, "link", "rel", "canonical");
    setMeta('meta[name="robots"]', "content", "index, follow", "meta", "name", "robots");
    setMeta('meta[property="og:type"]', "content", "article", "meta", "property", "og:type");
    setMeta('meta[property="og:title"]', "content", document.title, "meta", "property", "og:title");
    setMeta('meta[property="og:description"]', "content", metaDescription, "meta", "property", "og:description");
    setMeta('meta[property="og:url"]', "content", canonical, "meta", "property", "og:url");
    setMeta('meta[name="twitter:title"]', "content", document.title, "meta", "name", "twitter:title");
    setMeta('meta[name="twitter:description"]', "content", metaDescription, "meta", "name", "twitter:description");
    setMeta('meta[name="twitter:url"]', "content", canonical, "meta", "name", "twitter:url");
    main.replaceChildren(crumbs, content);
    const userPromise = currentUser();
    const currentCrumb = el(
      "span",
      "job-breadcrumb-current",
      job.title || t("jobDetails.fallbackTitle"),
    );
    currentCrumb.setAttribute("aria-current", "page");
    crumbs.append(el("span", "job-breadcrumb-separator", "→"), currentCrumb);
    const current = await userPromise;
    user = current;
    let isSaved = false;
    let application = null;
    let accountError = "";
    if (user) {
      try {
        const [saved, applications] = await Promise.all([
          api("/saved-jobs?limit=100"),
          api("/applications?limit=100"),
        ]);
        isSaved = saved.some((item) => String(item._id) === String(job._id));
        application =
          applications.find(
            (item) => String(item.job?._id || item.job) === String(job._id),
          ) || null;
      } catch {
        accountError = t("jobDetails.savedApplicationLoadFailed");
      }
    }
    const parsedDeadline = job.applicationDeadline
      ? new Date(job.applicationDeadline)
      : null;
    const closed =
      job.status === "EXPIRED" ||
      Boolean(
        parsedDeadline &&
        !Number.isNaN(parsedDeadline.getTime()) &&
        // Open until the last date ends in India (UTC+5:30).
        parsedDeadline.toISOString().slice(0, 10) < new Date(Date.now() + 19800000).toISOString().slice(0, 10),
      );
    const header = el("header", "job-detail-header");
    if (parsedDeadline && !Number.isNaN(parsedDeadline.getTime())) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const end = new Date(parsedDeadline);
      end.setHours(0, 0, 0, 0);
      const left = Math.round((end - today) / 86400000);
      const countdown = el("div", "job-detail-countdown");
      countdown.append(
        el("strong", left <= 3 ? "is-urgent" : "", closed ? "0" : String(Math.max(left, 0))),
        el("span", "", closed ? "Applications closed" : left <= 0 ? "Last day to apply" : `day${left === 1 ? "" : "s"} left to apply`),
      );
      header.append(countdown);
    }
    if (job.organization)
      header.append(el("p", "job-detail-eyebrow", job.organization));
    header.append(el("h1", "", job.title));
    const boardName = job.board?.name || job.boardName;
    if (boardName && job.board?.slug) {
      const boardLink = el("a", "job-detail-subtitle", boardName);
      boardLink.href = `/boards/${encodeURIComponent(job.board.slug)}`;
      header.append(boardLink);
    }
    const headingMeta = [job.category].filter(exists);
    if (headingMeta.length)
      header.append(el("p", "job-detail-subtitle", headingMeta.join(" · ")));
    const summary = el("dl", "job-detail-meta");
    field(summary, t("jobDetails.organization"), job.organization);
    field(summary, t("jobDetails.vacancies"), job.vacancyCount);
    field(summary, t("jobDetails.location"), job.location);
    field(summary, t("jobDetails.applicationDeadline"), date(job.applicationDeadline));
    field(summary, t("jobDetails.feeLastDate"), date(job.feeLastDate));
    field(summary, t("jobDetails.advertisementNumber"), job.advertisementNumber);
    field(summary, t("jobDetails.status"), closed ? t("jobDetails.applicationClosed") : t("jobDetails.open"));
    header.append(summary);
    content.replaceChildren(header);
    const actions = el("section", "job-detail-actions");
    if (closed)
      actions.append(el("p", "job-detail-closed", t("jobDetails.applicationClosed")));
    const applyUrl = safeUrl(job.officialApplyUrl);
    const websiteUrl = safeUrl(job.officialWebsite);
    if (!closed && applyUrl) {
      const apply = el(
        "a",
        "job-detail-button is-primary",
        t("jobDetails.applyOfficial"),
      );
      apply.href = applyUrl;
      apply.target = "_blank";
      apply.rel = "noopener noreferrer";
      actions.append(
        apply,
        el(
          "p",
          "job-detail-external-note",
          t("jobDetails.leavingOfficialRecruitment"),
        ),
      );
    } else if (!closed && websiteUrl) {
      const website = el(
        "a",
        "job-detail-button is-primary",
        t("jobDetails.visitOfficial"),
      );
      website.href = websiteUrl;
      website.target = "_blank";
      website.rel = "noopener noreferrer";
      actions.append(
        website,
        el(
          "p",
          "job-detail-external-note",
          t("jobDetails.leavingOfficial"),
        ),
      );
    } else if (!closed)
      actions.append(
        el("p", "job-detail-muted", t("jobDetails.applicationLinkUnavailable")),
      );
    const message = el("p", "job-detail-message");
    liveMessage = message;
    const share = el("button", "job-detail-button job-detail-share", t("jobDetails.share"));
    share.type = "button";
    share.setAttribute("aria-label", `${t("jobDetails.shareJobAria")} ${job.title || t("jobDetails.fallbackTitle")}`);
    share.addEventListener("click", async () => {
      const shareUrl = new URL(
        `/jobs/${encodeURIComponent(job.slug || job._id)}`,
        window.location.origin,
      ).href;
      const data = {
        title: job.title || t("jobDetails.shareFallbackTitle"),
        text: `${t("jobDetails.shareViewPrefix")} ${job.title || t("jobDetails.fallbackTitle")}${job.organization ? ` ${t("jobDetails.atOrganization")} ${job.organization}` : ""} ${t("jobDetails.shareOnSuffix")}`,
        url: shareUrl,
      };
      // A browser can offer sharing and still refuse it, so fall back to copying.
      if (navigator.share) {
        try {
          await navigator.share(data);
          return;
        } catch (error) {
          if (error.name === "AbortError") return;
        }
      }
      message.textContent = (await copyText(data.url))
        ? t("jobDetails.jobLinkCopied")
        : `${t("jobDetails.copyFailed")} ${data.url}`;
    });
    const controls = el("div", "job-detail-user-actions");
    const save = el(
      "button",
      "job-detail-button",
      isSaved ? t("jobDetails.saved") : t("jobDetails.saveJob"),
    );
    save.type = "button";
    save.disabled = isSaved;
    const unsave = el("button", "job-detail-button", t("jobDetails.unsave"));
    unsave.type = "button";
    unsave.hidden = !isSaved;
    const track = el(
      "button",
      "job-detail-button",
      application ? t("jobDetails.updateApplication") : t("jobDetails.trackApplication"),
    );
    track.type = "button";
    const tracker = el("div", "job-detail-tracker");
    const openTracker = () =>
      addApplicationForm(tracker, String(job._id), application, (saved) => {
        application = saved;
        track.textContent = t("jobDetails.updateApplication");
        renderApplicationSummary(tracker, saved, openTracker);
        message.textContent = t("jobDetails.applicationSaved");
      });
    if (application)
      renderApplicationSummary(tracker, application, openTracker);
    if (!closed) {
      controls.append(save, unsave, track, share);
      actions.append(controls, message, tracker);
      save.addEventListener("click", async () => {
        if (!user) {
          showSignIn(message, "jobDetails.capabilitySave");
          return;
        }
        save.disabled = true;
        save.textContent = t("jobDetails.saving");
        try {
          await api(`/saved-jobs/${job._id}`, { method: "POST" });
          isSaved = true;
          save.textContent = t("jobDetails.saved");
          unsave.hidden = false;
        } catch (error) {
          message.textContent = apiError(error, "errors.requestFailed");
          save.textContent = t("jobDetails.saveJob");
        } finally {
          save.disabled = isSaved;
        }
      });
      unsave.addEventListener("click", async () => {
        unsave.disabled = true;
        try {
          await api(`/saved-jobs/${job._id}`, { method: "DELETE" });
          isSaved = false;
          save.textContent = t("jobDetails.saveJob");
          save.disabled = false;
          unsave.hidden = true;
          message.textContent = t("jobDetails.jobRemovedFromSaved");
        } catch (error) {
          message.textContent = apiError(error, "errors.requestFailed");
        } finally {
          unsave.disabled = false;
        }
      });
      track.addEventListener("click", () => {
        if (!user) {
          showSignIn(message, "jobDetails.capabilityTrack");
          return;
        }
        openTracker();
      });
    }
    if (closed) actions.append(share);
    actions.append(
      closed ? message : el("span", "job-detail-closed-spacer", ""),
    );
    content.append(actions);
    if (accountError) message.textContent = accountError;
    if (closed)
      content.append(
        el(
          "p",
          "job-detail-closed-note",
          t("jobDetails.noLongerAcceptingApplications"),
        ),
      );
    const sections = el("div", "job-detail-sections");
    renderEligibilityCheck(sections, job, user);
    const { article, steps } = splitHowToApply(Array.isArray(job.contentDocument) ? job.contentDocument : []);
    if (article.length && window.JInfoJobContent) {
      const articleSection = el("section", "job-detail-section job-article");
      articleSection.append(window.JInfoJobContent.renderDocument(article));
      sections.append(articleSection);
    }
    else if (job.description) section(sections, t("jobDetails.aboutRecruitment")).append(el("p", "", job.description));
    if (!closed) renderFormKit(sections, job);
    renderHowToApply(sections, job, steps);
    listSection(sections, t("jobDetails.syllabus"), job.syllabusResources);
    listSection(sections, t("jobDetails.previousYearPapers"), job.pyqResources);
    listSection(sections, t("jobDetails.mockTests"), job.mockTestResources);
    listSection(sections, t("jobDetails.studyMaterials"), job.studyResources);
    listSection(sections, t("jobDetails.otherResources"), job.otherResources);
    const sourceRows = [];
    if (job.source?.name) sourceRows.push([t("jobDetails.source"), job.source.name]);
    if (job.source?.organization)
      sourceRows.push([t("jobDetails.organization"), job.source.organization]);
    if (job.source?.websiteUrl || job.sourceUrl)
      sourceRows.push([
        t("jobDetails.sourceWebsite"),
        job.source?.websiteUrl || job.sourceUrl,
      ]);
    if (job.officialWebsite)
      sourceRows.push([t("jobDetails.officialWebsite"), job.officialWebsite]);
    if (job.officialNotificationUrl)
      sourceRows.push([t("jobDetails.officialNotification"), job.officialNotificationUrl]);
    if (sourceRows.length) {
      const sourceSection = section(sections, t("jobDetails.officialSource"));
      const list = el("ul", "job-detail-source-list");
      sourceRows.forEach(([label, value]) => {
        const row = el("li");
        if ([t("jobDetails.sourceWebsite"), t("jobDetails.officialWebsite"), t("jobDetails.officialNotification")].includes(label)) {
          const sourceLink = link(`${label} ↗`, value);
          row.append(sourceLink || el("span", "", label));
        } else {
          row.append(el("strong", "", `${label}: `), el("span", "", value));
        }
        list.append(row);
      });
      sourceSection.append(list);
    }
    try {
      const related = await api(
        `/jobs/public/${encodeURIComponent(String(job._id))}/related`,
      );
      if (Array.isArray(related) && related.length) {
        const group = section(sections, t("jobDetails.relatedJobs"));
        group.classList.add("job-related-section");
        const cards = el("div", "job-related-grid");
        related
          .slice(0, 3)
          .filter(
            (item) =>
              String(item._id) !== String(job._id) &&
              item.status === "PUBLISHED",
          )
          .forEach((item) => {
            const card = el("article", "job-card job-related-card");
            const icon = el(
              "div",
              "job-icon",
              (item.board?.name || "Set Become Get").slice(0, 2).toUpperCase(),
            );
            const info = el("div", "job-info");
            info.append(
              el("div", "job-name", item.title || t("jobDetails.fallbackTitle")),
              el("div", "job-org", item.organization || item.board?.name || ""),
            );
            card.append(icon, info);
            const actions = el("div", "job-actions");
            if (item.applicationDeadline)
              actions.append(
                el(
                  "div",
                  "deadline job-related-deadline",
                  t("jobDetails.lastApply", { date: date(item.applicationDeadline) }),
                ),
              );
            const more = el("a", "small-btn", t("jobDetails.moreInfo"));
            more.href = `/jobs/${encodeURIComponent(item.slug || item._id)}`;
            actions.append(more);
            card.append(actions);
            cards.append(card);
          });
        if (cards.children.length) {
          group.append(cards);
          const params = new URLSearchParams({ excludeJobId: String(job._id) });
          if (job.board?.slug) params.set("board", job.board.slug);
          else if (job.category) params.set("category", job.category);
          const all = el("a", "job-related-all", t("jobDetails.viewAllRelated"));
          all.href = `/jobs?${params.toString()}`;
          group.append(all);
        } else group.remove();
      }
    } catch (error) {
      console.warn("Related jobs unavailable", error);
    }
    if (sections.children.length) content.append(sections);
  }
  start();
})();
