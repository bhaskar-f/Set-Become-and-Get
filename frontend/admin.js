(() => {
  const root = document.querySelector("#adminRoot");
  if (!root || !window.location.pathname.startsWith("/admin")) return;
  document.body.classList.add("admin-shell");
  root.hidden = false;
  const STATUSES = [
    "DRAFT",
    "PENDING_REVIEW",
    "APPROVED",
    "PUBLISHED",
    "REJECTED",
    "EXPIRED",
    "ARCHIVED",
  ];
  const state = {
    user: null,
    path: window.location.pathname,
    page: 1,
    filters: {},
    resourceMessage: "",
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const button = (label, action, cls = "") => {
    const b = el("button", `admin-button ${cls}`, label);
    b.type = "button";
    if (typeof action === "function") b.addEventListener("click", action);
    return b;
  };
  const api = async (path, options = {}) => {
    const request = () =>
      fetch(`${window.JPEDIA_CONFIG?.API_BASE_URL || "/api"}${path}`, {
        credentials: "include",
        ...options,
        headers: {
          ...(options.body && !(options.body instanceof FormData)
            ? { "Content-Type": "application/json" }
            : {}),
          ...(options.headers || {}),
        },
      });
    let response = await request();
    if (response.status === 401 && path !== "/auth/refresh") {
      const refreshed = await fetch(`${window.JPEDIA_CONFIG?.API_BASE_URL || "/api"}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (refreshed.ok) response = await request();
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) {
      const error = new Error(
        result.error?.message || `Request failed (${response.status})`,
      );
      error.status = response.status;
      error.code = result.error?.code;
      error.details = result.error?.details;
      throw error;
    }
    return { data: result.data, pagination: result.pagination };
  };
  const formatDate = (value) =>
    value
      ? new Date(value).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "—";
  const statusBadge = (value) =>
    el(
      "span",
      `admin-status status-${String(value || "UNKNOWN").toLowerCase()}`,
      value || "UNKNOWN",
    );
  const params = (values) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(values))
      if (v !== "" && v !== undefined && v !== null) q.set(k, v);
    return q.toString();
  };
  function notice(message, kind = "") {
    const n = el("div", `admin-notice ${kind}`, message);
    n.setAttribute("role", "status");
    return n;
  }
  function gate(code, title, message) {
    root.replaceChildren();
    const box = el("section", "admin-gate");
    box.append(
      el("div", "admin-wordmark", "Set Become Get Admin"),
      el("h1", "", title),
      el("p", "", message),
    );
    if (code === 401) {
      const a = el("a", "admin-button", "Sign in on Set Become Get");
      a.href = "/";
      box.append(a);
    }
    const back = el("a", "admin-back", "Return to Set Become Get");
    back.href = "/";
    box.append(back);
    root.append(box);
  }
  const navItems = [
    ["Dashboard", "/admin", "dashboard"],
    ["Jobs", "/admin/jobs", "jobs"],
    ["Job Discovery", "/admin/job-discovery", "discovery"],
    ["Users", "/admin/users", "users"],
    ["Authors", "/admin/authors", "authors"],
    ["Boards", "/admin/boards", "boards"],
    ["Communities", "/admin/communities", "communities"],
    ["Resources", "/admin/resources", "resources"],
    ["Notifications", "/admin/notifications", "notifications"],
    ["FAQs", "/admin/faqs", "faqs"],
    ["Daily Learning", "/admin/daily-learning", "daily-learning"],
    ["Mock Tests", "/admin/mock-tests", "mock-tests"],
    ["Recruitment Sources", "/admin/recruitment-sources", "sources"],
  ];
  const authorNavItems = [
    ["Dashboard", "/admin", "dashboard"],
    ["My Jobs", "/admin/jobs", "jobs"],
    ["Create Job", "/admin/jobs/new", "create"],
    ["Drafts", "/admin/jobs/drafts", "drafts"],
    ["Pending Review", "/admin/jobs/pending", "pending"],
    ["Rejected", "/admin/jobs/rejected", "rejected"],
    ["Published", "/admin/jobs/published", "published"],
    ["Resources", "/admin/resources", "resources"],
    ["Profile", "/admin/profile", "profile"],
    ["My account", "/admin/account", "account"],
  ];
  function shell(active) {
    const layout = el("div", "admin-layout");
    const sidebar = el("aside", "admin-sidebar");
    sidebar.id = "adminMenu";
    const nav = el("nav", "admin-nav");
    nav.setAttribute("aria-label", "Admin navigation");
    const visibleNav =
      state.user.role === "AUTHOR"
        ? authorNavItems
        : [
            ...navItems,
            ...(state.user.role === "SUPER_ADMIN"
              ? [
                  ["Social Links", "/admin/social-links", "social"],
                  ["Staff", "/admin/staff", "staff"],
                  ["Audit Log", "/admin/audit-log", "audit"],
                ]
              : []),
            ["My account", "/admin/account", "account"],
          ];
    for (const [label, href, key] of visibleNav) {
      const a = el("a", active === key ? "is-active" : "", label);
      a.href = href;
      if (active === key) a.setAttribute("aria-current", "page");
      a.addEventListener("click", (event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        navigate(href);
      });
      nav.append(a);
    }
    sidebar.append(nav);
    // One header for every admin and author page: menu (narrow screens), logo, role, name, logout.
    const bar = el("header", "admin-topbar");
    const menu = button("Menu", () => {
      const open = layout.classList.toggle("is-menu-open");
      menu.setAttribute("aria-expanded", String(open));
    }, "admin-menu-button");
    menu.setAttribute("aria-controls", sidebar.id);
    menu.setAttribute("aria-expanded", "false");
    const brand = el("a", "admin-brand-link");
    brand.href = "/";
    const logo = el("img");
    logo.src = "/logo.png";
    logo.alt = "Set Become Get";
    brand.append(logo);
    const roleLabel = { AUTHOR: "Author", ADMIN: "Admin", SUPER_ADMIN: "Super admin" }[state.user.role] || state.user.role;
    const account = el("div", "admin-topbar-account");
    account.append(el("span", "admin-topbar-name", state.user.name), button("Logout", logout));
    bar.append(menu, brand, el("span", "admin-role", roleLabel), account);
    const main = el("div", "admin-main");
    const content = el("main", "admin-content");
    main.append(content);
    layout.append(bar, sidebar, main);
    root.replaceChildren(layout);
    return content;
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {}
    window.location.assign("/");
  }
  function table(headers, rows) {
    const wrap = el("div", "admin-table-wrap"),
      t = el("table", "admin-table"),
      head = el("thead"),
      tr = el("tr");
    const columnType = (header) => {
      const label = String(header).toLowerCase();
      if (/action/.test(label)) return "actions-cell";
      if (
        /date|deadline|created|updated|when|reviewed|submitted|published|discovered|fetched/.test(
          label,
        )
      )
        return "table-date";
      if (/status|active|verified|role/.test(label)) return "table-status";
      if (
        /title|organization|summary|description|content|question|answer|website/.test(
          label,
        )
      )
        return "table-text";
      return "";
    };
    headers.forEach((h) => tr.append(el("th", columnType(h), h)));
    head.append(tr);
    const body = el("tbody");
    rows.forEach((row) => {
      [...row.cells].forEach((cell, index) => {
        const kind = columnType(headers[index] || "");
        if (kind) cell.classList.add(kind);
        if (kind === "actions-cell" && cell.querySelector("button, a")) {
          const group = el("div", "actions-group");
          while (cell.firstChild) group.append(cell.firstChild);
          cell.append(group);
          group
            .querySelectorAll("button, a")
            .forEach((control) =>
              control.classList.add("dashboard-action-btn"),
            );
        }
      });
      body.append(row);
    });
    t.append(head, body);
    wrap.append(t);
    return wrap;
  }
  function empty(message) {
    return el("div", "admin-empty", message);
  }
  function paginationBar(meta, onPage) {
    const bar = el("div", "admin-pagination");
    const info = meta.total
      ? `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total}`
      : "No results";
    bar.append(
      el("span", "", info),
      button(
        "Previous",
        () => onPage(Math.max(1, meta.page - 1)),
        meta.page <= 1 ? "is-disabled" : "",
      ),
      button(
        "Next",
        () => onPage(meta.page + 1),
        !meta.hasNextPage ? "is-disabled" : "",
      ),
    );
    bar.querySelectorAll("button").forEach((b, i) => {
      if ((i === 1 && meta.page <= 1) || (i === 2 && !meta.hasNextPage))
        b.disabled = true;
    });
    return bar;
  }
  function actionsFor(job) {
    const wrap = el("div", "admin-row-actions");
    wrap.append(button("View", () => viewJob(job._id)));
    if (["ADMIN", "SUPER_ADMIN"].includes(state.user.role)) {
      wrap.append(
        button("Edit", () => location.assign(`/admin/jobs/${job._id}/edit`)),
      );
      if (job.status === "PENDING_REVIEW") {
        wrap.append(
          button("Approve", () => jobAction(job, "approve"), "is-primary"),
          button("Reject", () => rejectJob(job), "is-danger"),
        );
      }
      if (["DRAFT", "REJECTED"].includes(job.status))
        wrap.append(
          button("Submit for review", () => submitJob(job), "is-primary"),
        );
      if (job.status === "APPROVED")
        wrap.append(
          button("Publish", () => jobAction(job, "publish"), "is-primary"),
        );
      if (job.status !== "ARCHIVED")
        wrap.append(
          button(job.status === "PUBLISHED" ? "Unpublish" : "Archive", () =>
            jobAction(job, "unpublish"),
          ),
        );
      if (state.user.role === "SUPER_ADMIN")
        wrap.append(
          button("Delete permanently", () => deleteJob(job, true), "is-danger"),
        );
    } else if (
      state.user.role === "AUTHOR" &&
      String(job.author?._id || job.author) === String(state.user._id)
    ) {
      if (["DRAFT", "REJECTED"].includes(job.status)) {
        wrap.append(
          button("Edit", () => location.assign(`/admin/jobs/${job._id}/edit`)),
        );
        wrap.append(
          button("Submit for review", () => submitJob(job), "is-primary"),
        );
        wrap.append(button("Delete", () => deleteJob(job), "is-danger"));
      }
    }
    return wrap;
  }
  function jobRow(job) {
    const tr = el("tr");
    const title = el("td");
    title.append(
      el("strong", "", job.title || "Untitled Draft"),
    );
    const source = job.source?.name || job.sourceUrl || "—";
    [
      title,
      el("td", "", job.organization || "—"),
      el("td", "", job.board?.name || job.boardName || "—"),
      el("td", "", job.category || "—"),
      el("td", "", ""),
    ].forEach((cell) => tr.append(cell));
    tr.children[4].append(statusBadge(job.status));
    tr.append(
      el("td", "", formatDate(job.applicationDeadline)),
      el("td", "", source),
      el("td", "", formatDate(job.createdAt)),
    );
    const actionCell = el("td");
    actionCell.append(actionsFor(job));
    tr.append(actionCell);
    if (tr.cells.length !== 9)
      throw new Error(`Job list row has ${tr.cells.length} cells; expected 9.`);
    return tr;
  }
  function recentJobRow(job) {
    const row = jobRow(job);
    row.insertBefore(
      el("td", "", formatDate(job.updatedAt)),
      row.lastElementChild,
    );
    if (row.cells.length !== 10)
      throw new Error(
        `Recent job row has ${row.cells.length} cells; expected 10.`,
      );
    return row;
  }
  async function jobAction(job, action) {
    const routes = {
      approve: `/admin/jobs/${job._id}/approve`,
      publish: `/admin/jobs/${job._id}/publish`,
      unpublish: `/admin/jobs/${job._id}/unpublish`,
    };
    const confirmation = {
      approve:
        "Approve this recruitment for publication review? This does not publish it.",
      publish: "Publish this approved recruitment?",
      unpublish: "Archive this recruitment and remove it from public listings?",
    }[action];
    if (confirmation && !window.confirm(confirmation)) return;
    try {
      await api(routes[action], { method: "POST" });
      await renderJobs(state.page, state.filters);
    } catch (error) {
      showError(error);
    }
  }
  async function rejectJob(job) {
    const reason = window.prompt("Reason for rejection (required):");
    if (reason === null) return;
    if (reason.trim().length < 2) {
      showError(
        new Error("Enter a rejection reason of at least two characters."),
      );
      return;
    }
    try {
      await api(`/admin/jobs/${job._id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await renderJobs(state.page, state.filters);
    } catch (error) {
      showError(error);
    }
  }
  async function submitJob(job) {
    try {
      await api(`/jobs/${job._id}/submit-review`, { method: "POST" });
      await renderJobs(state.page, state.filters);
    } catch (error) {
      showError(error);
    }
  }
  async function deleteJob(job, administrative = false) {
    const message = administrative
      ? `Permanently delete “${job.title}”?\n\nThis is allowed only when no saved jobs or applications reference it. Historical relationships must be archived instead.`
      : "Delete draft?\n\nThis will permanently delete this job draft. This action cannot be undone.";
    if (!window.confirm(message)) return;
    try {
      await api(`/jobs/${job._id}`, { method: "DELETE" });
      await renderRoute();
    } catch (error) {
      showError(error);
    }
  }
  function showError(error) {
    const target = root.querySelector(".admin-content");
    if (target)
      target.prepend(
        notice(
          error.status === 401
            ? "Your session expired. Please sign in again."
            : error.status === 403
              ? "You do not have permission for that action."
              : error.message,
          "is-error",
        ),
      );
  }
  async function viewJob(id) {
    try {
      const { data } = await api(`/jobs/${encodeURIComponent(id)}`);
      previewJob(data, true);
    } catch (error) {
      showError(error);
    }
  }
  async function renderDashboard() {
    if (state.user.role === "AUTHOR") {
      const content = shell("dashboard");
      const heading = el("div", "admin-page-heading");
      heading.append(
        el("h1", "", `Good day, ${state.user.name}`),
        button(
          "Create Job",
          () => location.assign("/admin/jobs/new"),
          "is-primary",
        ),
      );
      content.append(
        heading,
        el(
          "p",
          "admin-muted",
          "Recruitment workspace · prepare structured information, verify it, then submit for review.",
        ),
      );
      try {
        const { data } = await api("/jobs/mine/summary");
        const grid = el("section", "admin-stat-grid");
        [
          ["DRAFT", "Drafts"],
          ["PENDING_REVIEW", "Pending Review"],
          ["REJECTED", "Rejected"],
          ["PUBLISHED", "Published"],
        ].forEach(([key, label]) => {
          const card = el("article", "admin-stat-card");
          card.append(
            el("span", "", label),
            el("strong", "", String(data.counts?.[key] ?? 0)),
          );
          grid.append(card);
        });
        content.append(grid, el("h2", "admin-section-title", "Recent Jobs"));
        if (data.recent?.length)
          content.append(
            table(
              [
                "Job Title",
                "Organization",
                "Board",
                "Category",
                "Status",
                "Deadline",
                "Source",
                "Created",
                "Updated",
                "Actions",
              ],
              data.recent.map(recentJobRow),
            ),
          );
        else
          content.append(
            empty(
              "No jobs yet. Use Create Job and paste an AI answer to add your first job.",
            ),
          );
      } catch (error) {
        content.append(notice(error.message, "is-error"));
      }
      return;
    }
    const content = shell("dashboard");
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Dashboard"));
    content.append(heading);
    try {
      const { data } = await api("/admin/dashboard");
      const cards = [
        ["Jobs", data.totalJobs],
        ["Draft", data.jobs?.DRAFT],
        ["Pending Review", data.jobs?.PENDING_REVIEW],
        ["Approved", data.jobs?.APPROVED],
        ["Published", data.jobs?.PUBLISHED],
        ["Rejected", data.jobs?.REJECTED],
        ["Expired", data.jobs?.EXPIRED],
        ["Users", data.totalUsers],
        ["Active Users", data.activeUsers],
        ["Verified Users", data.verifiedUsers],
        ["Authors", data.totalAuthors],
        ["Active Authors", data.activeAuthors],
        ["Boards", data.totalBoards],
        ["Communities", data.totalCommunities],
        ["Resources", data.totalResources],
        ["FAQs", data.totalFaqs],
        ["Active Sources", data.activeSources],
        ["Failed Sources", data.failedSources],
        ["Pending Discoveries", data.discoveries],
      ];
      const grid = el("section", "admin-stat-grid");
      cards.forEach(([label, value]) => {
        const card = el("article", "admin-stat-card");
        card.append(
          el("span", "", label),
          el("strong", "", String(value ?? 0)),
        );
        grid.append(card);
      });
      content.append(grid);
      const shortcuts = el("section", "admin-shortcuts");
      shortcuts.append(el("h2", "", "Job workflow"));
      shortcuts.append(
        button(
          "Review pending jobs",
          () => location.assign("/admin/jobs/review"),
          "is-primary",
        ),
        button("Manage jobs", () => location.assign("/admin/jobs")),
        button("Review discoveries", () =>
          location.assign("/admin/job-discovery"),
        ),
      );
      content.append(shortcuts);
      const activity = el("section", "admin-subsection");
      activity.append(el("h2", "", "Recent administrative activity"));
      const events = data.recentActivity || [];
      if (events.length) {
        const rows = events.map((item) => {
          const row = el("tr");
          row.append(
            el("td", "", formatDate(item.createdAt)),
            el("td", "", item.actor?.name || "—"),
            el("td", "", item.actorRole || "—"),
            el("td", "", item.action),
            el("td", "", item.summary || "—"),
          );
          return row;
        });
        activity.append(
          table(["When", "Actor", "Role", "Action", "Details"], rows),
        );
      } else activity.append(empty("No administrative activity recorded yet."));
      content.append(activity);
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  async function renderJobs(page = 1, filters = {}) {
    const authorFilter = {
      "/admin/jobs/drafts": "DRAFT",
      "/admin/jobs/pending": "PENDING_REVIEW",
      "/admin/jobs/rejected": "REJECTED",
      "/admin/jobs/published": "PUBLISHED",
    }[state.path];
    if (authorFilter && !filters.status)
      filters = { ...filters, status: authorFilter };
    state.page = page;
    state.filters = filters;
    const active = state.path.endsWith("/review") ? "review" : "jobs";
    const content = shell(authorFilter ? state.path.split("/").pop() : "jobs");
    const heading = el("div", "admin-page-heading");
    heading.append(
      el(
        "h1",
        "",
        active === "review"
          ? "Pending review"
          : {
              DRAFT: "Drafts",
              PENDING_REVIEW: "Pending Review",
              REJECTED: "Rejected",
              PUBLISHED: "Published",
            }[authorFilter] || "Jobs",
      ),
    );
    const controls = el("div", "admin-page-actions");
    if (active !== "review")
      controls.append(
        button(
          "Create job",
          () => location.assign("/admin/jobs/new"),
          "is-primary",
        ),
      );
    heading.append(controls);
    content.append(heading);
    const form = el("form", "admin-filter-form");
    const q = el("input");
    q.name = "q";
    q.placeholder = "Search title, organization, category";
    q.value = filters.q || "";
    form.append(q);
    const status = el("select");
    status.name = "status";
    status.append(new Option("All statuses", ""));
    STATUSES.forEach((s) => status.append(new Option(s, s)));
    status.value = filters.status || "";
    form.append(status);
    const category = el("input");
    category.name = "category";
    category.placeholder = "Category";
    category.value = filters.category || "";
    form.append(category);
    if (["ADMIN", "SUPER_ADMIN"].includes(state.user.role)) {
      const source = el("input");
      source.name = "source";
      source.placeholder = "Source";
      source.value = filters.source || "";
      form.append(source);
    }
    const apply = el("button", "admin-button", "Search");
    apply.type = "submit";
    form.append(apply);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      renderJobs(1, Object.fromEntries(new FormData(form)));
    });
    if (active !== "review") content.append(form);
    try {
      const isAdmin = ["ADMIN", "SUPER_ADMIN"].includes(state.user.role);
      const query = params({ ...filters, page, limit: 20 });
      const path =
        active === "review"
          ? `/admin/jobs/pending?${params({ page, limit: 20 })}`
          : isAdmin
            ? `/admin/jobs?${query}`
            : `/jobs/mine?${query}`;
      const { data, pagination } = await api(path);
      content.append(
        data.length
          ? table(
              [
                "Job Title",
                "Organization",
                "Board",
                "Category",
                "Status",
                "Application Deadline",
                "Source",
                "Created",
                "Actions",
              ],
              data.map((job) => jobRow(job)),
            )
          : empty("No jobs match these filters."),
      );
      content.append(
        paginationBar(pagination, (number) => renderJobs(number, filters)),
      );
      if (active === "review") await renderPendingDiscoveries(content);
    } catch (error) {
      content.append(
        notice(
          error.status === 403
            ? "You do not have permission to view these jobs."
            : error.message,
          "is-error",
        ),
      );
    }
  }
  async function renderPendingDiscoveries(content) {
    const section = el("section", "admin-subsection");
    section.append(
      el("h2", "", "Automatically discovered jobs awaiting review"),
    );
    try {
      const { data } = await api(
        `/admin/discoveries?${params({ status: "PENDING_REVIEW", page: 1, limit: 20 })}`,
      );
      if (!data.length)
        section.append(empty("No discovered jobs are awaiting review."));
      else {
        const rows = data.map((item) => {
          const tr = el("tr");
          tr.append(
            el("td", "", item.rawTitle || item.extractedData?.title || "—"),
            el(
              "td",
              "",
              item.extractedData?.organization ||
                item.source?.organization ||
                "—",
            ),
            el("td", "", item.source?.name || "—"),
            el("td", "", item.sourceUrl || "—"),
            el("td", "", formatDate(item.discoveredAt)),
            el("td", "", item.processingStatus),
          );
          const td = el("td");
          td.append(
            button("View", () => openDiscovery(item._id)),
            button("Create draft job", () => promote(item), "is-primary"),
          );
          tr.append(td);
          return tr;
        });
        section.append(
          table(
            [
              "Title",
              "Organization",
              "Source",
              "Source URL",
              "Discovered",
              "Review status",
              "Actions",
            ],
            rows,
          ),
        );
      }
    } catch (error) {
      section.append(notice(error.message, "is-error"));
    }
    content.append(section);
  }
  function viewDiscovery(item) {
    const dialog = el("dialog", "admin-dialog");
    dialog.append(
      button("Close", () => dialog.close()),
      el("h2", "", item.rawTitle || "Discovery details"),
    );
    const fields = [
      ["Source", item.source?.name],
      ["Source URL", item.sourceUrl],
      ["Discovered", formatDate(item.discoveredAt)],
      ["Duplicate / review status", item.processingStatus],
      ["Matched job", item.matchedJob?.title],
      ["Last processing error", item.error],
      ["Raw source content", item.rawContent],
      ["Extracted fields", JSON.stringify(item.extractedData || {}, null, 2)],
      [
        "Processing history",
        (item.processingHistory || [])
          .map(
            (entry) =>
              `${entry.status} · ${formatDate(entry.at)}${entry.note ? ` · ${entry.note}` : ""}`,
          )
          .join("\n"),
      ],
    ];
    const dl = el("dl", "admin-detail-list");
    fields.forEach(([k, v]) => {
      if (v) {
        dl.append(el("dt", "", k), el("dd", "", String(v)));
      }
    });
    dialog.append(dl);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  async function openDiscovery(id) {
    try {
      const { data } = await api(`/admin/discoveries/${id}`);
      viewDiscovery(data);
    } catch (error) {
      showError(error);
    }
  }
  async function associateDiscovery(item, resolution = "MATCHED") {
    try {
      const { data: jobs } = await api(`/admin/jobs?page=1&limit=100`);
      if (!jobs.length) {
        showError(
          new Error("Create or find a job before associating this discovery."),
        );
        return;
      }
      const dialog = el("dialog", "admin-dialog"),
        form = el("form", "admin-job-form"),
        label = el("label", "admin-field");
      label.append(
        el(
          "span",
          "",
          resolution === "DUPLICATE" ? "Matching job" : "Associate with job",
        ),
      );
      const select = el("select");
      jobs.forEach((job) =>
        select.append(
          new Option(
            `${job.title} · ${job.organization} · ${job.status}`,
            job._id,
          ),
        ),
      );
      label.append(select);
      form.append(label);
      const feedback = el("div", "admin-form-feedback"),
        save = el(
          "button",
          "admin-button is-primary",
          resolution === "DUPLICATE" ? "Confirm duplicate" : "Associate job",
        );
      save.type = "submit";
      form.append(
        save,
        button("Cancel", () => dialog.close()),
        feedback,
      );
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          const path =
            resolution === "DUPLICATE"
              ? `/admin/discoveries/${item._id}/resolve`
              : `/admin/discoveries/${item._id}/associate`;
          const body =
            resolution === "DUPLICATE"
              ? { resolution, matchedJob: select.value }
              : { jobId: select.value };
          await api(path, { method: "POST", body: JSON.stringify(body) });
          dialog.close();
          renderDiscoveries();
        } catch (error) {
          feedback.replaceChildren(notice(error.message, "is-error"));
        }
      });
      dialog.append(form);
      root.append(dialog);
      dialog.showModal();
      dialog.addEventListener("close", () => dialog.remove(), { once: true });
    } catch (error) {
      showError(error);
    }
  }
  async function resolveDiscovery(item, resolution) {
    if (resolution === "DUPLICATE" && !item.matchedJob?._id)
      return associateDiscovery(item, "DUPLICATE");
    const message =
      resolution === "DUPLICATE"
        ? "Confirm this record duplicates the linked job? Its discovery history will be retained."
        : "Clear duplicate status and return this discovery to pending human review? It will not be published.";
    if (!window.confirm(message)) return;
    try {
      await api(`/admin/discoveries/${item._id}/resolve`, {
        method: "POST",
        body: JSON.stringify({
          resolution,
          ...(resolution === "DUPLICATE"
            ? { matchedJob: item.matchedJob._id }
            : {}),
        }),
      });
      renderDiscoveries();
    } catch (error) {
      showError(error);
    }
  }
  async function retryDiscovery(item) {
    if (
      !window.confirm(
        "Retry this failed source through its active verified adapter? Discovered jobs remain unpublished.",
      )
    )
      return;
    try {
      await api(`/admin/discoveries/${item._id}/retry`, { method: "POST" });
      const target = root.querySelector(".admin-content");
      target?.prepend(
        notice(
          "Source reprocessing started; human review is still required.",
          "is-success",
        ),
      );
    } catch (error) {
      showError(error);
    }
  }
  async function promote(item) {
    if (!window.confirm("Create a draft job from this discovery? You'll then paste the AI answer for its notification."))
      return;
    try {
      const { data } = await api(`/admin/discoveries/${item._id}/promote`, { method: "POST" });
      location.assign(`/admin/jobs/${encodeURIComponent(data._id)}/edit`);
    } catch (error) {
      showError(error);
    }
  }
  async function renderDiscoveries() {
    const content = shell("discovery");
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Job Discovery"));
    content.append(heading);
    const meta = el(
      "p",
      "admin-muted",
      "Stored discovery records only. Promoting a record creates a PENDING_REVIEW job; publishing always requires a separate action.",
    );
    content.append(meta);
    try {
      const { data, pagination } = await api(
        `/admin/discoveries?${params({ status: "ALL", page: state.page, limit: 20 })}`,
      );
      const rows = data.map((item) => {
        const tr = el("tr");
        tr.append(
          el("td", "", item.rawTitle || item.extractedData?.title || "—"),
          el(
            "td",
            "",
            item.extractedData?.organization ||
              item.source?.organization ||
              "—",
          ),
          el("td", "", item.source?.name || "—"),
          el("td", "", formatDate(item.discoveredAt)),
          el(
            "td",
            "",
            item.processingStatus === "DUPLICATE"
              ? "Duplicate"
              : "Not marked duplicate",
          ),
          el("td", "", item.processingStatus),
        );
        const td = el("td", "");
        td.append(button("View", () => openDiscovery(item._id)));
        if (item.processingStatus !== "MATCHED")
          td.append(button("Associate job", () => associateDiscovery(item)));
        if (item.processingStatus === "DUPLICATE")
          td.append(
            button("Clear duplicate", () =>
              resolveDiscovery(item, "PENDING_REVIEW"),
            ),
          );
        if (
          ["DUPLICATE", "DISCOVERED", "PENDING_REVIEW", "ERROR"].includes(
            item.processingStatus,
          )
        )
          td.append(
            button("Mark duplicate", () => resolveDiscovery(item, "DUPLICATE")),
          );
        if (item.processingStatus === "ERROR")
          td.append(button("Retry", () => retryDiscovery(item)));
        if (item.processingStatus === "PENDING_REVIEW")
          td.append(
            button("Create draft job", () => promote(item), "is-primary"),
          );
        tr.append(td);
        return tr;
      });
      content.append(
        data.length
          ? table(
              [
                "Title",
                "Organization",
                "Source",
                "Discovered At",
                "Duplicate Status",
                "Review Status",
                "Actions",
              ],
              rows,
            )
          : empty("No discovered jobs."),
      );
      content.append(
        paginationBar(pagination, (p) => {
          state.page = p;
          renderDiscoveries();
        }),
      );
    } catch (error) {
      content.append(
        notice(
          error.status === 403
            ? "You do not have permission to view job discoveries."
            : error.message,
          "is-error",
        ),
      );
    }
  }
  async function renderSources() {
    const content = shell("sources");
    const heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", "Recruitment Sources"),
      button("Add source", () => openSourceEditor(), "is-primary"),
    );
    content.append(
      heading,
      el(
        "p",
        "admin-muted",
        "Manage approved source configuration. Fetching creates discovery records for human review; it never publishes a job.",
      ),
    );
    try {
      const { data } = await api("/admin/sources");
      const rows = data.map((source) => {
        const tr = el("tr");
        tr.append(
          el("td", "", source.name),
          el("td", "", source.organization || "—"),
          el("td", "", source.sourceType),
          el("td", "", source.websiteUrl || "—"),
          el("td", "", source.active ? "Active" : "Inactive"),
          el("td", "", formatDate(source.lastFetchedAt)),
          el("td", "", formatDate(source.lastSuccessAt)),
          el("td", "", source.lastError || "—"),
        );
        const actions = el("td");
        actions.append(
          button("Edit", () => openSourceEditor(source)),
          button(source.active ? "Deactivate" : "Activate", async () => {
            try {
              await api(`/admin/sources/${source._id}`, {
                method: "PATCH",
                body: JSON.stringify({ active: !source.active }),
              });
              renderSources();
            } catch (error) {
              showError(error);
            }
          }),
          button("Fetch now", async () => {
            if (
              !window.confirm(
                `Fetch source ${source.name}? Discovered jobs remain unpublished.`,
              )
            )
              return;
            try {
              await api(`/admin/sources/${source._id}/fetch`, {
                method: "POST",
              });
              notice("Source fetch started.", "is-success");
            } catch (error) {
              showError(error);
            }
          }),
        );
        tr.append(actions);
        return tr;
      });
      content.append(
        data.length
          ? table(
              [
                "Name",
                "Organization",
                "Source Type",
                "URL",
                "Status",
                "Last Checked",
                "Last Success",
                "Last Error",
                "Actions",
              ],
              rows,
            )
          : empty("No recruitment sources configured."),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  function openSourceEditor(item = {}) {
    const dialog = el("dialog", "admin-dialog"),
      form = el("form", "admin-job-form");
    field(form, "Name", "name", "text", item.name || "", { required: true });
    field(
      form,
      "Organization",
      "organization",
      "text",
      item.organization || "",
    );
    field(
      form,
      "Official website (HTTPS)",
      "websiteUrl",
      "url",
      item.websiteUrl || "",
    );
    field(
      form,
      "Fetch interval (hours)",
      "fetchInterval",
      "number",
      item.fetchInterval || 24,
      { min: 1, max: 168 },
    );
    const typeLabel = el("label", "admin-field");
    typeLabel.append(el("span", "", "Source type"));
    const type = el("select");
    type.name = "sourceType";
    ["MANUAL", "API", "RSS", "STATIC_HTML", "JAVASCRIPT_SITE", "PDF"].forEach(
      (x) => type.append(new Option(x, x)),
    );
    type.value = item.sourceType || "MANUAL";
    typeLabel.append(type);
    form.append(typeLabel);
    const official = el("input");
    official.type = "checkbox";
    official.checked = Boolean(item.isOfficial);
    const officialLabel = el("label", "admin-field");
    officialLabel.append(el("span", "", "Verified official source"), official);
    form.append(officialLabel);
    if (state.user.role !== "SUPER_ADMIN") officialLabel.hidden = true;
    const feedback = el("div", "admin-form-feedback"),
      save = el("button", "admin-button is-primary", "Save source");
    save.type = "submit";
    form.append(
      save,
      button("Cancel", () => dialog.close()),
      feedback,
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const body = {
        name: values.name,
        organization: values.organization,
        websiteUrl: values.websiteUrl || undefined,
        fetchInterval: Number(values.fetchInterval || 24),
        sourceType: values.sourceType,
        ...(state.user.role === "SUPER_ADMIN"
          ? { isOfficial: official.checked }
          : {}),
      };
      try {
        await api(item._id ? `/admin/sources/${item._id}` : "/admin/sources", {
          method: item._id ? "PATCH" : "POST",
          body: JSON.stringify(body),
        });
        dialog.close();
        renderSources();
      } catch (error) {
        feedback.replaceChildren(notice(error.message, "is-error"));
      }
    });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  function field(form, label, name, type = "text", value = "", attrs = {}) {
    const wrap = el("label", "admin-field");
    wrap.append(el("span", "", label));
    let input;
    if (type === "textarea") {
      input = el("textarea");
      input.rows = attrs.rows || 3;
    } else input = el("input");
    input.name = name;
    input.type = type === "textarea" ? "text" : type;
    if (value !== undefined && value !== null) input.value = value;
    if (attrs.required) input.required = true;
    if (attrs.min !== undefined) input.min = attrs.min;
    if (attrs.max !== undefined) input.max = attrs.max;
    if (attrs.step) input.step = attrs.step;
    if (attrs.placeholder) input.placeholder = attrs.placeholder;
    wrap.append(input);
    form.append(wrap);
    return input;
  }
  function multi(form, label, name, options, selected = [], requiredType) {
    const wrap = el("label", "admin-field");
    wrap.append(el("span", "", label));
    const select = el("select");
    select.name = name;
    select.multiple = true;
    const filtered = requiredType
      ? options.filter((item) => item.type === requiredType)
      : options;
    select.size = Math.min(5, Math.max(filtered.length, 2));
    const selectedIds = selected.map((item) => String(item?._id || item));
    filtered.forEach((item) => {
      const opt = new Option(`${item.title} · ${item.type}`, item._id);
      opt.selected = selectedIds.includes(String(item._id));
      select.append(opt);
    });
    wrap.append(select);
    form.append(wrap);
    return select;
  }
  const jobFieldLabels = {
    title: "Title", organization: "Organisation", board: "Board", category: "Category", tags: "Tags",
    location: "Location", advertisementNumber: "Advertisement number", description: "Overview", vacancyCount: "Total vacancies",
    applicationStartDate: "Apply start date", applicationDeadline: "Last date to apply", feeLastDate: "Fee last date", examDate: "Exam date",
    qualification: "Qualification", ageMin: "Minimum age", ageMax: "Maximum age", ageCutoffDate: "Age cutoff date", posts: "Posts",
    officialWebsite: "Website link", officialNotificationUrl: "Notification link", officialApplyUrl: "Apply link",
    howToApplyYoutubeUrl: "How-to-apply video", article: "Article", articleData: "JSON data", contentDocument: "Article",
    syllabusResources: "Syllabus resources", pyqResources: "Previous papers", mockTestResources: "Mock tests", studyResources: "Study materials", otherResources: "Other resources",
  };
  function validationMessage(error) {
    const issues = error.details?.issues;
    if (Array.isArray(issues) && issues.length) {
      return issues.map(({ path, message }) => `${Array.isArray(path) && path.length ? path.join(".") : "Request"}: ${message}`).join(" · ");
    }
    const fields = error.details?.fieldErrors;
    if (!fields || typeof fields !== "object") return error.message;
    const lines = Object.entries(fields).flatMap(([key, messages]) =>
      (Array.isArray(messages) ? messages : []).map(
        (message) => `${jobFieldLabels[key] || "Request"}: ${message}`,
      ),
    );
    return (
      [...(error.details.formErrors || []), ...lines].join(" · ") ||
      error.message
    );
  }
  // Renders a job (format v2) the way the editor previews it: facts, eligibility data, article.
  function jobPreviewArticle(data, documentNodes, boardName = "", videoUrl = "") {
    const F = window.SetBGetJobFormat;
    const article = el("article", "job-details-content");
    if (!data) {
      article.append(el("p", "admin-muted", "This job has no pasted AI answer yet. Open it in the editor and paste one."));
      return article;
    }
    const dates = data.dates || {}, links = data.links || {};
    const header = el("header", "job-detail-header");
    if (data.organization) header.append(el("p", "job-detail-eyebrow", data.organization));
    header.append(el("h1", "", data.title || "Untitled"));
    const facts = el("dl", "job-detail-meta");
    for (const [label, value] of [
      ["Board", boardName], ["Advertisement", data.advertisementNumber], ["Vacancies", data.totalVacancies],
      ["Location", data.location], ["Apply from", dates.applyStart], ["Last date", dates.applyEnd],
      ["Fee last date", dates.feeLastDate], ["Exam date", dates.exam],
      ["Notification", links.notification], ["Apply link", links.apply],
    ]) {
      if (value == null || value === "") continue;
      const row = el("div", "job-detail-field");
      row.append(el("dt", "", label), el("dd", "", String(value)));
      facts.append(row);
    }
    header.append(facts);
    article.append(header);
    const posts = Array.isArray(data.posts) ? data.posts : [];
    if (posts.length) {
      const section = el("section", "admin-paste-posts");
      section.append(el("h2", "", "Eligibility data (used for the eligibility check)"));
      const tableWrap = el("div", "admin-paste-table");
      const t = el("table");
      const head = el("tr");
      ["Post", "Vacancies", "Age", "Relaxation", "Qualification", "Other conditions"].forEach((h) => head.append(el("th", "", h)));
      t.append(head);
      posts.forEach((post) => {
        const age = post?.age || {};
        const relax = Object.entries(post?.relaxationYears || {}).filter(([, v]) => v != null).map(([k, v]) => `${k} +${v}`).join(", ");
        const level = F?.LEVELS[post?.qualification?.level]?.label || post?.qualification?.level || "—";
        const other = [
          post?.gender && post.gender !== "any" ? `${post.gender} only` : "",
          post?.domicileRequired ? `Resident of ${post.domicileRequired}` : "",
          ...(Array.isArray(post?.otherConditions) ? post.otherConditions : []),
        ].filter(Boolean).join("; ");
        const row = el("tr");
        [
          post?.name || "—",
          post?.vacancies ?? "—",
          age.min != null || age.max != null ? `${age.min ?? "any"}–${age.max ?? "any"}${age.cutoffDate ? ` on ${age.cutoffDate}` : ""}` : "—",
          relax || "—",
          `${level}${post?.qualification?.detail ? `: ${post.qualification.detail}` : ""}`,
          other || "—",
        ].forEach((value) => row.append(el("td", "", String(value))));
        t.append(row);
      });
      tableWrap.append(t);
      section.append(tableWrap);
      article.append(section);
    }
    const uploads = F?.cleanUploads(data.uploads) || [];
    if (uploads.length) {
      const section = el("section", "admin-paste-posts");
      section.append(el("h2", "", "Files the form asks for (check against the notice)"));
      const list = el("ul");
      uploads.forEach((upload) => list.append(el("li", "", `${upload.name || upload.type}: ${[F.uploadRule(upload) || "no size given", upload.nameAndDate ? "name and date on the photo" : "", upload.note].filter(Boolean).join("; ")}`)));
      section.append(list);
      article.append(section);
    }
    if (documentNodes?.length && window.JInfoJobContent) article.append(window.JInfoJobContent.renderDocument(documentNodes));
    const videoId = window.JInfoYouTubeVideoId?.(videoUrl) || null;
    if (videoId) {
      const video = el("section", "admin-paste-video");
      video.append(el("h2", "", "How-to-apply video"));
      const frame = el("div", "job-detail-video-frame");
      const iframe = el("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}`;
      iframe.title = "How-to-apply video preview";
      iframe.loading = "lazy";
      iframe.allowFullscreen = true;
      frame.append(iframe);
      video.append(frame);
      article.append(video);
    }
    return article;
  }
  function previewJob(job, readOnly = false) {
    const dialog = el("dialog", "admin-dialog admin-job-preview");
    const label = el("p", "admin-preview-label", readOnly ? `VIEW ONLY · ${String(job.status || "").replaceAll("_", " ")}` : "PREVIEW — NOT PUBLISHED");
    const body = el("div", "admin-preview-content");
    body.append(label, jobPreviewArticle(job.articleData, job.contentDocument, job.board?.name || job.boardName || "", job.howToApplyYoutubeUrl));
    dialog.append(button("Close Preview", () => dialog.close()), body);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  // Job format v2: copy prompt -> paste AI answer -> check -> preview -> save.
  async function renderPasteEditor(id) {
    const F = window.SetBGetJobFormat;
    const isNew = id === "new";
    const content = shell(isNew && state.user.role === "AUTHOR" ? "create" : "jobs");
    const heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", isNew ? "Create Job" : "Edit Job"),
      button("← Back to Jobs", () => location.assign("/admin/jobs")),
    );
    content.append(heading);
    if (!F) {
      content.append(notice("The job format script did not load. Refresh the page.", "is-error"));
      return;
    }
    let job = {}, boards = [], resources = [], taxonomy = { categories: [], boards: [] };
    try {
      const [boardResult, taxonomyResult, jobResult, resourceResult] = await Promise.all([
        api("/boards?limit=100"),
        fetch("/data/job-taxonomy.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
        isNew ? null : api(`/jobs/${encodeURIComponent(id)}`),
        api("/resources?limit=100").catch(() => ({ data: [] })),
      ]);
      resources = resourceResult.data || [];
      boards = boardResult.data || [];
      taxonomy = { ...taxonomy, ...taxonomyResult };
      if (jobResult) job = jobResult.data || {};
    } catch (error) {
      content.append(notice(error.message, "is-error"));
      return;
    }
    if (!isNew && state.user.role === "AUTHOR" && !["DRAFT", "REJECTED"].includes(job.status)) {
      content.append(
        notice(`This ${job.status.replaceAll("_", " ").toLowerCase()} job is read-only while its workflow is locked.`),
        button("View Job", () => viewJob(job._id)),
      );
      return;
    }
    if (!isNew && !job.articleData) {
      const missing = notice("This job has no AI answer yet. Give the AI prompt and the official notification to the AI, then paste its answer below.");
      const source = job.officialNotificationUrl || job.sourceUrl;
      if (source && /^https?:\/\//i.test(source)) {
        const link = el("a", "", " Open the notification ↗");
        link.href = source;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        missing.append(link);
      }
      content.append(missing);
    }
    if (!isNew && job.status)
      content.append(el("p", "admin-muted", `Status: ${job.status.replaceAll("_", " ")}`));

    const layout = el("div", "admin-paste");
    const left = el("section", "admin-paste-input");
    const right = el("section", "admin-paste-output");
    layout.append(left, right);
    content.append(layout);

    // Steps 1 and 2: prompt
    const step = (number, title, text) => {
      const box = el("div", "admin-paste-step");
      box.append(el("h2", "", `${number}. ${title}`));
      if (text) box.append(el("p", "admin-muted", text));
      left.append(box);
      return box;
    };
    const promptStep = step(1, "Copy the AI prompt", "It tells the AI exactly which format Set Become Get needs.");
    const promptStatus = el("span", "admin-muted");
    const copyPrompt = button("Copy AI prompt", async () => {
      copyPrompt.disabled = true;
      try {
        const { data } = await api("/jobs/ai-prompt");
        try {
          await navigator.clipboard.writeText(data.prompt);
          promptStatus.textContent = " Copied.";
        } catch {
          const box = el("textarea", "admin-paste-prompt");
          box.value = data.prompt;
          box.readOnly = true;
          promptStep.append(box);
          box.select();
          promptStatus.textContent = " Copy the prompt from the box below.";
        }
      } catch (error) {
        promptStatus.textContent = ` ${error.message}`;
      } finally {
        copyPrompt.disabled = false;
      }
    }, "is-secondary");
    promptStep.append(copyPrompt, promptStatus);
    step(2, "Ask the AI", "Open ChatGPT, Claude or Gemini. Attach the official notification PDF (or paste its text) and paste the prompt.");
    const pasteStep = step(3, "Paste the AI's full answer", "Paste everything, including the ```json and ```markdown blocks.");
    const answer = el("textarea", "admin-paste-answer");
    answer.rows = 22;
    answer.spellcheck = false;
    answer.placeholder = "```json\n{ … }\n```\n\n```markdown\n## Overview\n…\n```";
    answer.setAttribute("aria-label", "AI answer");
    answer.value = F.jobToAnswer(job);
    pasteStep.append(answer);
    const videoStep = step(4, "How-to-apply video (optional)", "Paste a YouTube link that shows how to fill this form. It appears in the How to Apply card on the job page.");
    const youtube = field(videoStep, "YouTube link", "howToApplyYoutubeUrl", "url", job.howToApplyYoutubeUrl || "", { placeholder: "https://www.youtube.com/watch?v=…" });
    youtube.addEventListener("input", () => {
      const value = youtube.value.trim();
      youtube.setCustomValidity(value && !window.JInfoYouTubeVideoId?.(value) ? "Use a YouTube video link." : "");
      renderPreview();
    });

    // Output: board, checks, preview
    const boardLabel = el("label", "admin-paste-board");
    boardLabel.append(el("span", "", "Board"));
    const boardSelect = el("select");
    boardSelect.append(new Option("— No board —", ""));
    boards.forEach((board) => boardSelect.append(new Option(board.name, board._id)));
    if (job.board) boardSelect.value = String(job.board?._id || job.board);
    let boardChosen = Boolean(job.board);
    boardSelect.addEventListener("change", () => { boardChosen = true; refresh(); });
    boardLabel.append(boardSelect);
    const extras = el("details", "admin-paste-extras");
    extras.append(el("summary", "", "Preparation resources (optional)"));
    const extrasForm = el("div", "admin-paste-extras-fields");
    const resourcePickers = [
      ["Syllabus", "syllabusResources", "SYLLABUS"],
      ["Previous year papers", "pyqResources", "PYQ"],
      ["Mock tests", "mockTestResources", "MOCK_TEST"],
      ["Study materials", "studyResources", "STUDY_MATERIAL"],
      ["Other resources", "otherResources", null],
    ].map(([label, key, type]) => {
      const select = multi(extrasForm, label, key, resources, job[key] || [], type);
      // Add a link or file without leaving the job form; it is selected at once.
      const add = button(`+ Add ${label.toLowerCase()} (link or file)`, () =>
        openResourceDialog({}, {
          type: type || "OTHER",
          onSaved(resource) {
            if (!resource?._id) return;
            resources.push(resource);
            // List it wherever its type fits; tick it in the clicked picker, or in
            // the picker for its type if the type was changed in the dialog.
            const fits = (picker) => !picker.dataset.type || picker.dataset.type === resource.type;
            const target = fits(select) ? select : resourcePickers.map(([, p]) => p).find((p) => p.dataset.type === resource.type) || select;
            for (const [, picker] of resourcePickers) {
              if (!fits(picker) && picker !== target) continue;
              const opt = new Option(`${resource.title} · ${resource.type}`, resource._id);
              opt.selected = picker === target;
              picker.append(opt);
              picker.size = Math.min(5, Math.max(picker.options.length, 2));
            }
            extrasForm.querySelector(".admin-paste-no-resources")?.remove();
          },
        }), "is-secondary");
      add.classList.add("admin-paste-add-resource");
      select.dataset.type = type || "";
      select.closest(".admin-field").after(add);
      return [key, select];
    });
    if (!resources.length) extrasForm.prepend(el("p", "admin-muted admin-paste-no-resources", "No resources yet. Use the add buttons below to paste a link or upload a file."));
    extras.append(extrasForm);
    if (resourcePickers.some(([key]) => job[key]?.length)) extras.open = true;
    // When the recruiter has no board yet, admins can create it here.
    const newBoard = el("div", "admin-paste-new-board");
    function offerBoard() {
      newBoard.replaceChildren();
      const data = parsed?.data;
      const name = String(data?.board || data?.organization || "").trim().slice(0, 120);
      if (!name || boardSelect.value || state.user.role === "AUTHOR") return;
      const create = button(`Create board "${name}"`, async () => {
        create.disabled = true;
        const website = data.links?.website;
        const organization = String(data.organization || "").slice(0, 160);
        try {
          const { data: board } = await api("/admin/boards", { method: "POST", body: JSON.stringify({ name, active: true, ...(organization ? { organization } : {}), ...(/^https:\/\//i.test(website || "") ? { officialWebsite: website } : {}) }) });
          boards.push(board);
          boardSelect.append(new Option(board.name, board._id));
          boardSelect.value = board._id;
          boardChosen = true;
          refresh();
        } catch (error) {
          create.disabled = false;
          newBoard.append(notice(validationMessage(error), "is-error"));
        }
      }, "is-secondary");
      newBoard.append(create);
    }
    const checks = el("div", "admin-paste-checks");
    checks.setAttribute("aria-live", "polite");
    const preview = el("div", "admin-paste-preview");
    right.append(el("h2", "", "Checks"), boardLabel, newBoard, extras, checks, el("h2", "", "Preview"), preview);

    let parsed = null;
    function renderChecks() {
      checks.replaceChildren();
      if (!parsed) return;
      const list = (items, cls, title) => {
        if (!items.length) return;
        const box = el("div", `admin-paste-list ${cls}`);
        box.append(el("strong", "", `${title} (${items.length})`));
        const ul = el("ul");
        items.forEach((item) => ul.append(el("li", "", item)));
        box.append(ul);
        checks.append(box);
      };
      list(parsed.errors, "is-error", "Fix before saving");
      list(parsed.warnings, "is-warning", "Check these");
      if (!parsed.errors.length && !parsed.warnings.length)
        checks.append(el("div", "admin-paste-list is-ok", "All checks passed."));
    }
    function renderPreview() {
      preview.replaceChildren();
      if (!parsed?.data) {
        preview.append(el("p", "admin-muted", "The preview appears once the answer is pasted."));
        return;
      }
      preview.append(jobPreviewArticle(parsed.data, parsed.document, boardSelect.value ? boardSelect.selectedOptions[0].text : "", youtube.value.trim()));
    }
    function refresh() {
      parsed = F.parseAnswer(answer.value, { categories: taxonomy.categories, boardTypes: taxonomy.boards });
      if (parsed.data && !boardChosen) {
        const match = F.matchBoard(parsed.data, boards);
        boardSelect.value = match ? match._id : "";
      }
      if (parsed.data && !boardSelect.value && !isBlankText(parsed.data.board))
        parsed.warnings.push(`No board on the site matches "${parsed.data.board}". Choose one above or add the board first.`);
      renderChecks();
      offerBoard();
      renderPreview();
    }
    const isBlankText = (value) => value == null || !String(value).trim();
    let timer;
    answer.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 300);
    });
    refresh();

    // Save / submit
    const feedback = el("div", "admin-form-feedback");
    const footer = el("div", "admin-form-actions admin-paste-actions");
    const save = button("Save Draft", null, "is-primary");
    let savedId = isNew ? null : id;
    async function persist() {
      refresh();
      if (parsed.errors.length) throw new Error("Fix the errors in Checks before saving.");
      if (youtube.value.trim() && !window.JInfoYouTubeVideoId?.(youtube.value.trim())) throw new Error("The how-to-apply video must be a YouTube video link.");
      const payload = F.toJobPayload(parsed.data, parsed.markdown, parsed.document, { boardId: boardSelect.value });
      for (const [key, select] of resourcePickers) payload[key] = [...select.selectedOptions].map((option) => option.value);
      payload.howToApplyYoutubeUrl = youtube.value.trim();
      const response = savedId
        ? await api(`/jobs/${encodeURIComponent(savedId)}`, { method: "PATCH", body: JSON.stringify(payload) })
        : await api("/jobs", { method: "POST", body: JSON.stringify(payload) });
      if (!savedId) {
        savedId = response.data?._id;
        if (!savedId) throw new Error("The server did not return the saved draft ID.");
      }
      return response.data;
    }
    save.addEventListener("click", async () => {
      save.disabled = true;
      feedback.replaceChildren();
      try {
        const wasNew = isNew && savedId === null;
        await persist();
        feedback.replaceChildren(notice("Draft saved.", "is-success"));
        if (wasNew) setTimeout(() => location.assign(`/admin/jobs/${savedId}/edit`), 600);
      } catch (error) {
        feedback.replaceChildren(notice(validationMessage(error), "is-error"));
      } finally {
        save.disabled = false;
      }
    });
    const submit = button("Save and Submit for Review", async () => {
      submit.disabled = true;
      feedback.replaceChildren();
      try {
        await persist();
        await api(`/jobs/${encodeURIComponent(savedId)}/submit-review`, { method: "POST" });
        feedback.replaceChildren(notice("Submitted for review.", "is-success"));
        setTimeout(() => location.assign("/admin/jobs"), 700);
      } catch (error) {
        feedback.replaceChildren(notice(validationMessage(error), "is-error"));
      } finally {
        submit.disabled = false;
      }
    }, "is-secondary");
    if (isNew || ["DRAFT", "REJECTED"].includes(job.status)) footer.append(save, submit);
    else footer.append(save);
    content.append(feedback, footer);
  }
  async function renderBoards(page = 1, filters = {}) {
    const content = shell("boards");
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Boards"));
    heading.append(
      button(
        "Create Board",
        () => location.assign("/admin/boards/new"),
        "is-primary",
      ),
    );
    content.append(heading);
    const form = el("form", "admin-filter-form");
    const search = el("input");
    search.name = "q";
    search.type = "search";
    search.placeholder = "Search name, organization, or category";
    search.value = filters.q || "";
    const active = el("select");
    active.name = "active";
    active.append(
      new Option("All boards", ""),
      new Option("Active", "true"),
      new Option("Inactive", "false"),
    );
    active.value = filters.active || "";
    const submit = el("button", "admin-button", "Search");
    submit.type = "submit";
    form.append(search, active, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      renderBoards(1, values);
    });
    content.append(form);
    try {
      const query = new URLSearchParams({ page: String(page), limit: "20" });
      for (const [key, value] of Object.entries(filters))
        if (value) query.set(key, value);
      const { data, pagination } = await api(`/admin/boards?${query}`);
      const rows = data.map((board) => {
        const row = el("tr");
        row.append(
          el("td", "", board.name),
          el("td", "", board.organization || "—"),
          el("td", "", board.category || "—"),
          el("td", "", board.active ? "Active" : "Inactive"),
          el("td", "", String(board.publishedJobs || 0)),
        );
        const website = el("td");
        const safeWebsite = safeHttpUrl(board.officialWebsite);
        if (safeWebsite) {
          const anchor = el("a", "", "Visit ↗");
          anchor.href = safeWebsite;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          website.append(anchor);
        } else website.textContent = "—";
        row.append(website);
        const actions = el("td");
        const controls = el("div", "admin-row-actions");
        controls.append(
          button("View", () =>
            location.assign(`/boards/${encodeURIComponent(board.slug)}`),
          ),
          button("Edit", () =>
            location.assign(`/admin/boards/${board._id}/edit`),
          ),
          button(board.active ? "Deactivate" : "Activate", async () => {
            try {
              await api(`/admin/boards/${board._id}`, {
                method: "PATCH",
                body: JSON.stringify({ active: !board.active }),
              });
              await renderBoards(page, filters);
            } catch (error) {
              showError(error);
            }
          }),
        );
        if (state.user.role === "SUPER_ADMIN")
          controls.append(
            button(
              "Delete permanently",
              async () => {
                if (
                  !window.confirm(
                    `Permanently delete board “${board.name}”? This is allowed only when no jobs, communities, resources or sources reference it. Otherwise deactivate it.`,
                  )
                )
                  return;
                try {
                  await api(`/admin/boards/${board._id}`, { method: "DELETE" });
                  await renderBoards(page, filters);
                } catch (error) {
                  showError(error);
                }
              },
              "is-danger",
            ),
          );
        actions.append(controls);
        row.append(actions);
        return row;
      });
      content.append(
        data.length
          ? table(
              [
                "Board Name",
                "Organization",
                "Category",
                "Active",
                "Published Jobs",
                "Official Website",
                "Actions",
              ],
              rows,
            )
          : empty("No boards found."),
        paginationBar(pagination, (nextPage) =>
          renderBoards(nextPage, filters),
        ),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  function safeHttpUrl(value) {
    if (typeof value !== "string" || !/^https?:\/\//i.test(value.trim()))
      return null;
    try {
      const parsed = new URL(value.trim());
      return ["http:", "https:"].includes(parsed.protocol) &&
        !parsed.username &&
        !parsed.password
        ? parsed.href
        : null;
    } catch {
      return null;
    }
  }
  async function renderBoardEditor(id) {
    const isNew = id === "new";
    const content = shell("boards");
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", isNew ? "Create Board" : "Edit Board"));
    content.append(heading);
    const feedback = el("div", "admin-form-feedback");
    let board = {};
    try {
      if (!isNew)
        ({ data: board } = await api(
          `/admin/boards/${encodeURIComponent(id)}`,
        ));
      const form = el("form", "admin-job-form");
      const name = field(form, "Name", "name", "text", board.name || "", {
        required: true,
      });
      const slug = field(form, "Slug", "slug", "text", board.slug || "");
      if (isNew && !slug.value)
        name.addEventListener("input", () => {
          slug.value = name.value
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        });
      field(
        form,
        "Short description",
        "shortDescription",
        "text",
        board.shortDescription || "",
      );
      field(
        form,
        "Description",
        "description",
        "textarea",
        board.description || "",
        { rows: 5 },
      );
      field(
        form,
        "Organization",
        "organization",
        "text",
        board.organization || "",
      );
      field(form, "Category", "category", "text", board.category || "");
      field(
        form,
        "Official website",
        "officialWebsite",
        "url",
        board.officialWebsite || "",
      );
      field(
        form,
        "Official notification website",
        "officialNotificationWebsite",
        "url",
        board.officialNotificationWebsite || "",
      );
      field(form, "Location", "location", "text", board.location || "");
      field(form, "Logo/Icon reference", "icon", "text", board.icon || "", {
        placeholder: "Icon key or verified image URL",
      });
      const activeLabel = el("label", "admin-field");
      activeLabel.append(el("span", "", "Active"));
      const active = el("input");
      active.type = "checkbox";
      active.name = "active";
      active.checked = board.active !== false;
      activeLabel.append(active);
      form.append(activeLabel);
      const footer = el("div", "admin-form-actions");
      const save = el("button", "admin-button is-primary", "Save Board");
      save.type = "submit";
      footer.append(
        save,
        button("Cancel", () => location.assign("/admin/boards")),
      );
      form.append(footer, feedback);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        save.disabled = true;
        save.textContent = "Saving...";
        feedback.replaceChildren();
        const values = Object.fromEntries(new FormData(form));
        const payload = { name: values.name.trim(), active: active.checked };
        for (const key of [
          "slug",
          "shortDescription",
          "description",
          "organization",
          "category",
          "officialWebsite",
          "officialNotificationWebsite",
          "location",
          "icon",
        ]) {
          if (key === "slug") {
            if (values[key]?.trim()) payload[key] = values[key].trim();
          } else if (!isNew || values[key]?.trim())
            payload[key] = values[key]?.trim() || "";
        }
        try {
          const response = await api(
            isNew ? "/admin/boards" : `/admin/boards/${encodeURIComponent(id)}`,
            { method: isNew ? "POST" : "PATCH", body: JSON.stringify(payload) },
          );
          feedback.replaceChildren(notice("Saved successfully.", "is-success"));
          if (isNew) location.assign(`/admin/boards/${response.data._id}/edit`);
          else board = response.data;
        } catch (error) {
          feedback.replaceChildren(
            notice(
              error.status === 400 || error.status === 409
                ? `Validation error: ${error.message}`
                : error.message,
              "is-error",
            ),
          );
        } finally {
          save.disabled = false;
          save.textContent = "Save Board";
        }
      });
      content.append(form);
    } catch (error) {
      content.append(
        notice(
          error.status === 404 ? "Board not found." : error.message,
          "is-error",
        ),
      );
    }
  }
  async function renderAuthorResources() {
    const content = shell("resources"),
      heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", "Preparation Resources"),
      button("Add Resource", () => openResourceDialog(), "is-primary"),
    );
    content.append(
      heading,
      el(
        "p",
        "admin-muted",
        "Resources are optional and reusable across jobs.",
      ),
    );
    if (state.resourceMessage) {
      content.append(notice(state.resourceMessage, "is-success"));
      state.resourceMessage = "";
    }
    try {
      const { data } = await api("/resources/mine?limit=100");
      if (!data.length) {
        content.append(empty("No resources created by you."));
        return;
      }
      const cards = el("div", "admin-resource-list");
      data.forEach((item) => {
        const card = el("article", "admin-resource-card");
        card.append(
          el("h2", "", item.title),
          el(
            "p",
            "admin-muted",
            `Type · ${(item.type || "").replaceAll("_", " ")}`,
          ),
        );
        const upload =
          item.sourceType === "UPLOAD" || Boolean(item.cloudinaryUrl);
        card.append(
          el(
            "p",
            "",
            "Source · " + (upload ? "Uploaded file" : "External link"),
          ),
        );
        if (upload && item.fileName)
          card.append(el("p", "", "File · " + item.fileName));
        card.append(
          el(
            "p",
            "",
            "Access · " +
              (upload
                ? item.accessMode === "DOWNLOAD"
                  ? "Download file"
                  : "Open in browser"
                : "External website"),
          ),
        );
        const actions = el("div", "admin-row-actions");
        actions.append(
          button("Edit", () => openResourceDialog(item)),
          button(
            "Remove",
            async () => {
              if (
                !confirm(
                  "Remove this resource?\n\nRemoving it from this recruitment will not delete a shared resource unless existing resource ownership rules explicitly require deletion.",
                )
              )
                return;
              try {
                await api(`/resources/${item._id}`, { method: "DELETE" });
                await renderAuthorResources();
              } catch (error) {
                content.prepend(notice(error.message, "is-error"));
              }
            },
            "is-danger",
          ),
        );
        card.append(actions);
        cards.append(card);
      });
      content.append(cards);
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  // options.type presets the resource type; options.onSaved(resource) replaces
  // the list refresh, so other forms (the job form) can pick the new resource.
  function openResourceDialog(item = {}, options = {}) {
    const dialog = el("dialog", "admin-dialog"),
      form = el("form", "admin-job-form");
    form.append(el("h2", "", item._id ? "Edit Resource" : "Add Resource"));
    field(form, "Resource title", "title", "text", item.title || "", {
      required: true,
    });
    const typeWrap = el("label", "admin-field");
    typeWrap.append(el("span", "", "Resource type"));
    const type = el("select");
    type.name = "type";
    [
      ["Syllabus", "SYLLABUS"],
      ["Previous Paper / PYQ", "PYQ"],
      ["Mock Test", "MOCK_TEST"],
      ["Study Material", "STUDY_MATERIAL"],
      ["Other", "OTHER"],
      ["How to Apply (legacy)", "HOW_TO_APPLY"],
    ].forEach(([label, value]) => type.append(new Option(label, value)));
    type.value = item.type || options.type || "SYLLABUS";
    typeWrap.append(type);
    form.append(typeWrap);
    field(
      form,
      "Description (optional)",
      "description",
      "textarea",
      item.description || "",
    );
    const sourceWrap = el("fieldset", "admin-resource-source");
    sourceWrap.append(el("legend", "", "Source"));
    const sourceValue =
      item.sourceType || (item.cloudinaryUrl ? "UPLOAD" : "EXTERNAL_URL");
    const externalLabel = el("label", "admin-radio"),
      external = el("input");
    external.type = "radio";
    external.name = "sourceType";
    external.value = "EXTERNAL_URL";
    external.checked = sourceValue === "EXTERNAL_URL";
    externalLabel.append(external, el("span", "", "External Link"));
    const uploadLabel = el("label", "admin-radio"),
      upload = el("input");
    upload.type = "radio";
    upload.name = "sourceType";
    upload.value = "UPLOAD";
    upload.checked = sourceValue === "UPLOAD";
    uploadLabel.append(upload, el("span", "", "Upload File"));
    sourceWrap.append(externalLabel, uploadLabel);
    form.append(sourceWrap);
    const sourceFields = el("div", "admin-resource-source-fields");
    const urlInput = field(
      sourceFields,
      "Resource URL",
      "externalUrl",
      "url",
      item.externalUrl || item.url || "",
      { placeholder: "https://" },
    );
    urlInput.required = external.checked;
    sourceFields.append(
      el(
        "small",
        "field-help",
        "This opens the external website in a new tab. Set Become Get cannot control whether the external website displays or downloads the content.",
      ),
    );
    const fileWrap = el("label", "admin-field");
    fileWrap.append(el("span", "", "Upload file"));
    const file = el("input");
    file.type = "file";
    file.accept = ".pdf,.png,.jpg,.jpeg,.webp";
    file.name = "file";
    if (item.fileName)
      fileWrap.append(el("small", "field-help", `Selected: ${item.fileName}`));
    fileWrap.append(file);
    sourceFields.append(fileWrap);
    const accessWrap = el("label", "admin-field");
    accessWrap.append(el("span", "", "When users click this resource"));
    const access = el("select");
    access.name = "accessMode";
    access.append(
      new Option("Open in browser", "INLINE"),
      new Option("Download file", "DOWNLOAD"),
    );
    access.value = item.accessMode || "INLINE";
    accessWrap.append(
      access,
      el(
        "small",
        "field-help",
        "Open in browser attempts to display the file when its format supports it.",
      ),
    );
    sourceFields.append(accessWrap);
    form.append(sourceFields);
    const updateSource = () => {
      const isUpload = upload.checked;
      urlInput.closest(".admin-field").hidden = isUpload;
      sourceFields.querySelector(".field-help").hidden = isUpload;
      fileWrap.hidden = !isUpload;
      accessWrap.hidden = !isUpload;
      urlInput.required = !isUpload;
    };
    form.addEventListener("change", updateSource);
    updateSource();
    const feedback = el("div", "admin-form-feedback"),
      actions = el("div", "admin-form-actions"),
      save = button("Save Resource", null, "is-primary");
    save.type = "submit";
    actions.append(
      button("Cancel", () => dialog.close()),
      save,
    );
    form.append(actions, feedback);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const isUpload = values.sourceType === "UPLOAD";
      const selectedFile = file.files[0];
      if (isUpload && !selectedFile && !item.cloudinaryUrl) {
        feedback.replaceChildren(
          notice("Choose a file to upload.", "is-error"),
        );
        return;
      }
      save.disabled = true;
      save.textContent = isUpload ? "Uploading…" : "Saving…";
      let cloudReceipt, saved;
      try {
        if (isUpload && selectedFile) {
          const metadata = {
            title: values.title,
            type: values.type,
            description: values.description || "",
            fileName: selectedFile.name,
            accessMode: values.accessMode,
            ...(item._id ? { resourceId: item._id } : {}),
          };
          const { data: intent } = await api("/resources/upload-signature", {
            method: "POST",
            body: JSON.stringify(metadata),
          });
          const uploadBody = new FormData();
          uploadBody.set("file", selectedFile);
          uploadBody.set("api_key", intent.apiKey);
          uploadBody.set("signature", intent.signature);
          for (const [name, value] of Object.entries(intent.params))
            uploadBody.set(name, String(value));
          const cloudResponse = await fetch(intent.uploadUrl, {
            method: "POST",
            body: uploadBody,
          });
          const cloudResult = await cloudResponse.json().catch(() => ({}));
          if (!cloudResponse.ok || cloudResult.error)
            throw new Error(
              cloudResult.error?.message ||
                "Cloudinary could not store this file.",
            );
          cloudReceipt = {
            public_id: cloudResult.public_id,
            resource_type: cloudResult.resource_type,
            version: cloudResult.version,
            signature: cloudResult.signature,
          };
          saved = await api("/resources/upload", {
            method: "POST",
            body: JSON.stringify({
              ...metadata,
              cloudinaryUpload: cloudReceipt,
            }),
          });
        } else if (isUpload && item._id) {
          saved = await api(`/resources/${item._id}`, {
            method: "PATCH",
            body: JSON.stringify({
              title: values.title,
              type: values.type,
              description: values.description,
              sourceType: "UPLOAD",
              accessMode: values.accessMode,
            }),
          });
        } else {
          const payload = {
            title: values.title,
            type: values.type,
            description: values.description,
            sourceType: "EXTERNAL_URL",
            externalUrl: values.externalUrl,
            url: values.externalUrl,
          };
          saved = await api(item._id ? `/resources/${item._id}` : "/resources", {
            method: item._id ? "PATCH" : "POST",
            body: JSON.stringify(payload),
          });
        }
        if (!options.onSaved) state.resourceMessage =
          isUpload && selectedFile
            ? "Resource uploaded successfully."
            : "Resource saved successfully.";
        dialog.close();
        if (options.onSaved) options.onSaved(saved?.data);
        else if (state.user.role === "AUTHOR") await renderAuthorResources();
        else await renderResources();
      } catch (error) {
        if (cloudReceipt) {
          await api("/resources/upload-abort", {
            method: "POST",
            body: JSON.stringify({ cloudinaryUpload: cloudReceipt }),
          }).catch(() => {});
        }
        feedback.replaceChildren(notice(error.message, "is-error"));
      } finally {
        save.disabled = false;
        save.textContent = "Save Resource";
      }
    });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  async function renderAuthorProfile() {
    const content = shell("profile"),
      heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Author Profile"));
    content.append(heading);
    try {
      const { data } = await api("/users/me"),
        form = el("form", "admin-job-form");
      field(form, "Name", "name", "text", data.user.name || "");
      field(
        form,
        "Profile image URL",
        "profilePicture",
        "url",
        data.user.profilePicture || "",
      );
      field(form, "Education", "education", "text", data.user.education || "");
      field(form, "Location", "location", "text", data.user.location || "");
      const feedback = el("div", "admin-form-feedback"),
        save = el("button", "admin-button is-primary", "Save Profile");
      save.type = "submit";
      form.append(save, feedback);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await api("/users/me", {
            method: "PATCH",
            body: JSON.stringify(Object.fromEntries(new FormData(form))),
          });
          feedback.replaceChildren(notice("Profile saved.", "is-success"));
        } catch (error) {
          feedback.replaceChildren(notice(error.message, "is-error"));
        }
      });
      content.append(form);
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  // Staff cannot open the visitors' settings page, so they change their own sign-in email and password here.
  async function renderAccount() {
    const content = shell("account"),
      heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "My account"));
    content.append(heading);
    let user;
    try {
      user = (await api("/users/me")).data.user;
    } catch (error) {
      content.append(notice(error.message, "is-error"));
      return;
    }
    const section = (title, text, submitLabel, onSubmit) => {
      const form = el("form", "admin-job-form"),
        feedback = el("div", "admin-form-feedback"),
        save = el("button", "admin-button is-primary", submitLabel);
      save.type = "submit";
      save.style.alignSelf = "end";
      feedback.setAttribute("role", "status");
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        save.disabled = true;
        feedback.replaceChildren();
        try {
          feedback.replaceChildren(notice(await onSubmit(form), "is-success"));
        } catch (error) {
          feedback.replaceChildren(notice(error.message, "is-error"));
        }
        save.disabled = false;
      });
      content.append(el("h2", "", title), el("p", "", text), form);
      return { form, end: () => form.append(save, feedback) };
    };

    const email = section(
      "Email",
      `You sign in with ${user.email || "no email yet"}. We send a link to the new address, and the change happens when you open it.`,
      "Send confirmation link",
      async (form) => {
        const address = form.elements.email.value.trim();
        const { data } = await api("/users/me/email", {
          method: "PATCH",
          body: JSON.stringify({ email: address }),
        });
        if (!data.verificationEmailSent)
          throw new Error("The email could not be sent. Please try again.");
        form.reset();
        return `Link sent to ${address}. Keep signing in with your current email until you open it.`;
      },
    );
    const address = field(email.form, "New email", "email", "email", "", { required: true });
    address.maxLength = 254;
    address.autocomplete = "email";
    email.end();

    const password = section(
      "Password",
      "Use at least 10 characters. You will be signed out everywhere and need to sign in again.",
      "Change password",
      async (form) => {
        const { currentPassword, newPassword, confirmPassword } = Object.fromEntries(new FormData(form));
        if (newPassword !== confirmPassword) throw new Error("The new passwords do not match.");
        await api("/users/me/password", {
          method: "PATCH",
          body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
        });
        form.reset();
        window.setTimeout(() => window.location.assign("/?auth=login"), 2500);
        return "Password changed. Taking you to sign in.";
      },
    );
    for (const [label, name, autocomplete] of [
      ["Current password", "currentPassword", "current-password"],
      ["New password", "newPassword", "new-password"],
      ["New password again", "confirmPassword", "new-password"],
    ]) {
      const input = field(password.form, label, name, "password", "", { required: true });
      input.autocomplete = autocomplete;
      input.maxLength = 128;
      if (name !== "currentPassword") input.minLength = 10;
    }
    password.end();
  }
  async function renderPeople(kind, page = 1, filters = {}) {
    const title =
      kind === "authors"
        ? "Authors"
        : kind === "staff"
          ? "Administration Staff"
          : "Users";
    const content = shell(kind === "staff" ? "users" : kind);
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", title));
    if (kind === "staff")
      heading.append(
        button("Create Admin or Author", () => openStaffEditor(), "is-primary"),
      );
    if (kind === "users" && state.user.role === "SUPER_ADMIN")
      heading.append(button("Create user", createManagedUser, "is-primary"));
    content.append(heading);
    const form = el("form", "admin-filter-form"),
      search = el("input");
    search.type = "search";
    search.name = "q";
    search.placeholder = "Search name, email, phone";
    search.value = filters.q || "";
    const role = el("select");
    role.name = "role";
    [
      ["All roles", ""],
      ["User", "USER"],
      ["Author", "AUTHOR"],
      ["Admin", "ADMIN"],
      ["Super Admin", "SUPER_ADMIN"],
    ].forEach(([label, value]) => role.append(new Option(label, value)));
    role.value = filters.role || "";
    const active = el("select");
    active.name = "active";
    [
      ["All status", ""],
      ["Active", "true"],
      ["Inactive", "false"],
    ].forEach(([label, value]) => active.append(new Option(label, value)));
    active.value = filters.active || "";
    const submit = el("button", "admin-button", "Search");
    submit.type = "submit";
    form.append(search, role, active, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      renderPeople(kind, 1, Object.fromEntries(new FormData(form)));
    });
    content.append(form);
    try {
      const { data, pagination } = await api(
        `/admin/${kind}?${params({ ...filters, page, limit: 20 })}`,
      );
      const rows = data.map((person) => {
        const row = el("tr");
        row.append(
          el("td", "", person.name || "—"),
          el("td", "", person.email || "—"),
          el("td", "", person.phoneNumber || "—"),
          el("td", "", person.role),
          el("td", "", person.isEmailVerified ? "Verified" : "Unverified"),
          el("td", "", person.isPhoneVerified ? "Verified" : "Unverified"),
          el("td", "", person.isActive ? "Active" : "Inactive"),
          el("td", "", formatDate(person.createdAt)),
        );
        if (kind === "authors") {
          const counts = person.jobCounts || {};
          row.append(
            el(
              "td",
              "",
              String(Object.values(counts).reduce((a, b) => a + b, 0)),
            ),
            el("td", "", String(counts.DRAFT || 0)),
            el("td", "", String(counts.PENDING_REVIEW || 0)),
            el("td", "", String(counts.PUBLISHED || 0)),
          );
        }
        const td = el("td");
        const controls = el("div", "admin-row-actions");
        if (kind === "staff" && state.user.role === "SUPER_ADMIN") {
          controls.append(
            button("Edit", async () => {
              const name = window.prompt("Account name", person.name || "");
              if (name === null) return;
              const phoneNumber = window.prompt(
                "Mobile number (blank to clear)",
                person.phoneNumber || "",
              );
              if (phoneNumber === null) return;
              try {
                await api(`/admin/users/${person._id}`, {
                  method: "PATCH",
                  body: JSON.stringify({
                    name: name.trim(),
                    phoneNumber: phoneNumber.trim(),
                  }),
                });
                renderPeople(kind, page, filters);
              } catch (error) {
                showError(error);
              }
            }),
            button("Reset password", async () => {
              if (
                !window.confirm(
                  `Send secure password reset instructions to ${person.email}?`,
                )
              )
                return;
              try {
                await api(`/admin/staff/${person._id}/password-reset`, {
                  method: "POST",
                });
                const target = root.querySelector(".admin-content");
                target?.prepend(
                  notice(
                    "Password reset instructions were sent.",
                    "is-success",
                  ),
                );
              } catch (error) {
                showError(error);
              }
            }),
          );
        }
        if (kind !== "staff" || state.user.role === "SUPER_ADMIN")
          controls.append(
            button(person.isActive ? "Deactivate" : "Activate", async () => {
              if (
                !window.confirm(
                  `${person.isActive ? "Deactivate" : "Activate"} ${person.name}? Existing content and history will be retained.`,
                )
              )
                return;
              try {
                await api(`/admin/users/${person._id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ isActive: !person.isActive }),
                });
                renderPeople(kind, page, filters);
              } catch (error) {
                showError(error);
              }
            }),
          );
        if (state.user.role === "SUPER_ADMIN" && kind === "authors")
          controls.prepend(
            button("Edit profile", async () => {
              const name = window.prompt("Author name", person.name || "");
              if (name === null) return;
              const phoneNumber = window.prompt(
                "Mobile number (blank to leave unchanged)",
                person.phoneNumber || "",
              );
              if (phoneNumber === null) return;
              try {
                await api(`/admin/users/${person._id}`, {
                  method: "PATCH",
                  body: JSON.stringify({
                    name: name.trim(),
                    ...(phoneNumber.trim()
                      ? { phoneNumber: phoneNumber.trim() }
                      : {}),
                  }),
                });
                renderPeople(kind, page, filters);
              } catch (error) {
                showError(error);
              }
            }),
          );
        if (
          state.user.role === "SUPER_ADMIN" &&
          person.role !== "SUPER_ADMIN"
        ) {
          const select = el("select");
          ["USER", "AUTHOR", "ADMIN"].forEach((value) =>
            select.append(new Option(value, value)),
          );
          select.value = person.role;
          controls.append(
            select,
            button("Change role", async () => {
              if (
                !window.confirm(
                  `Change ${person.name}'s role to ${select.value}?`,
                )
              )
                return;
              try {
                await api(`/admin/users/${person._id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ role: select.value }),
                });
                renderPeople(kind, page, filters);
              } catch (error) {
                showError(error);
              }
            }),
          );
        }
        td.append(controls);
        row.append(td);
        return row;
      });
      const headers = [
        "Name",
        "Email",
        "Phone",
        "Role",
        "Email",
        "Phone",
        "Status",
        "Created",
        ...(kind === "authors"
          ? ["Jobs", "Drafts", "Review", "Published"]
          : []),
        "Actions",
      ];
      content.append(
        data.length
          ? table(headers, rows)
          : empty(`No ${title.toLowerCase()} found.`),
        paginationBar(pagination, (next) => renderPeople(kind, next, filters)),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  async function createManagedUser() {
    const name = window.prompt("New user name");
    if (name === null || !name.trim()) return;
    const email = window.prompt("New user email");
    if (email === null || !email.trim()) return;
    const phoneNumber = window.prompt(
      "Mobile number (optional, E.164 format)",
      "",
    );
    if (phoneNumber === null) return;
    if (
      !window.confirm(
        `Create user ${email.trim()} and send secure password setup instructions?`,
      )
    )
      return;
    try {
      await api("/admin/users", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          ...(phoneNumber.trim() ? { phoneNumber: phoneNumber.trim() } : {}),
        }),
      });
      renderPeople("users");
    } catch (error) {
      showError(error);
    }
  }
  function openStaffEditor() {
    const dialog = el("dialog", "admin-dialog"),
      form = el("form", "admin-job-form");
    field(form, "Name", "name", "text", "", { required: true });
    field(form, "Email", "email", "email", "", { required: true });
    const label = el("label", "admin-field");
    label.append(el("span", "", "Role"));
    const role = el("select");
    role.name = "role";
    role.append(new Option("Admin", "ADMIN"), new Option("Author", "AUTHOR"));
    label.append(role);
    form.append(
      label,
      el(
        "p",
        "admin-muted",
        "A password reset link will be sent to this email. No password is shown or stored in the browser.",
      ),
    );
    const feedback = el("div", "admin-form-feedback"),
      save = el("button", "admin-button is-primary", "Create account");
    save.type = "submit";
    form.append(
      save,
      button("Cancel", () => dialog.close()),
      feedback,
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (
        !window.confirm(
          `Create ${role.value} account and send password setup instructions?`,
        )
      )
        return;
      const values = Object.fromEntries(new FormData(form));
      try {
        await api("/admin/staff", {
          method: "POST",
          body: JSON.stringify(values),
        });
        dialog.close();
        renderPeople("staff");
      } catch (error) {
        feedback.replaceChildren(notice(error.message, "is-error"));
      }
    });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  async function renderCommunities(page = 1, filters = {}) {
    const content = shell("communities"),
      heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", "Communities"),
      button("Create community", () => openCommunityEditor(), "is-primary"),
    );
    content.append(heading);
    const form = el("form", "admin-filter-form"),
      q = el("input");
    q.name = "q";
    q.placeholder = "Search community or exam";
    q.value = filters.q || "";
    const active = el("select");
    active.name = "active";
    active.append(
      new Option("All status", ""),
      new Option("Active", "true"),
      new Option("Inactive", "false"),
    );
    active.value = filters.active || "";
    const submit = el("button", "admin-button", "Search");
    submit.type = "submit";
    form.append(q, active, submit);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      renderCommunities(1, Object.fromEntries(new FormData(form)));
    });
    content.append(form);
    try {
      const { data, pagination } = await api(
        `/admin/communities?${params({ ...filters, page, limit: 20 })}`,
      );
      const rows = data.map((item) => {
        const row = el("tr");
        row.append(
          el("td", "", item.name),
          el("td", "", item.slug),
          el("td", "", item.board?.name || "—"),
          el("td", "", item.exam || "—"),
          el("td", "", item.active ? "Active" : "Inactive"),
          el("td", "", String(item.memberCount || 0)),
          el("td", "", String(item.postCount || 0)),
        );
        const td = el("td");
        td.append(
          button("Edit", () => openCommunityEditor(item)),
          button(item.active ? "Deactivate" : "Activate", async () => {
            try {
              await api(`/admin/communities/${item._id}`, {
                method: "PATCH",
                body: JSON.stringify({ active: !item.active }),
              });
              renderCommunities(page, filters);
            } catch (error) {
              showError(error);
            }
          }),
          button("Moderate reports", () => renderModeration(item._id)),
        );
        row.append(td);
        return row;
      });
      content.append(
        data.length
          ? table(
              [
                "Name",
                "Slug",
                "Board",
                "Exam",
                "Status",
                "Members",
                "Posts",
                "Actions",
              ],
              rows,
            )
          : empty("No communities found."),
        paginationBar(pagination, (next) => renderCommunities(next, filters)),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  function openCommunityEditor(item = {}) {
    const dialog = el("dialog", "admin-dialog"),
      form = el("form", "admin-job-form");
    field(form, "Name", "name", "text", item.name || "", { required: true });
    field(form, "Slug", "slug", "text", item.slug || "");
    field(form, "Exam", "exam", "text", item.exam || "");
    field(
      form,
      "Description",
      "description",
      "textarea",
      item.description || "",
      { rows: 4 },
    );
    const active = el("input");
    active.type = "checkbox";
    active.checked = item.active !== false;
    const label = el("label", "admin-field");
    label.append(el("span", "", "Active"), active);
    form.append(label);
    const feedback = el("div", "admin-form-feedback"),
      save = el("button", "admin-button is-primary", "Save community");
    save.type = "submit";
    form.append(
      save,
      button("Cancel", () => dialog.close()),
      feedback,
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const body = {
        name: values.name,
        slug: values.slug || undefined,
        exam: values.exam,
        description: values.description,
        active: active.checked,
      };
      try {
        await api(
          item._id ? `/admin/communities/${item._id}` : "/admin/communities",
          { method: item._id ? "PATCH" : "POST", body: JSON.stringify(body) },
        );
        dialog.close();
        renderCommunities();
      } catch (error) {
        feedback.replaceChildren(notice(error.message, "is-error"));
      }
    });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  async function renderModeration(communityId) {
    const content = shell("communities"),
      heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Community Reports"));
    content.append(heading);
    try {
      const { data } = await api("/admin/reports?status=ALL&page=1&limit=50");
      const filtered = communityId
        ? data.filter(
            (x) =>
              String(
                x.targetContent?.community?._id ||
                  x.targetContent?.post?.community ||
                  "",
              ) === String(communityId),
          )
        : data;
      const rows = filtered.map((report) => {
        const row = el("tr");
        const target = report.targetContent;
        row.append(
          el("td", "", report.reporter?.name || "—"),
          el("td", "", report.targetType),
          el("td", "", report.reason),
          el("td", "", report.description || "—"),
          el(
            "td",
            "",
            target?.title ||
              target?.body ||
              "Target unavailable or already removed",
          ),
          el("td", "", report.status),
          el("td", "", formatDate(report.createdAt)),
          el("td", "", report.reviewedBy?.name || "—"),
          el("td", "", formatDate(report.reviewedAt)),
        );
        const td = el("td");
        if (report.status === "OPEN")
          [
            ["Dismiss", "DISMISSED"],
            ["Review", "REVIEWED"],
            ["Remove content", "ACTIONED"],
          ].forEach(([label, status]) =>
            td.append(
              button(label, async () => {
                if (
                  status === "ACTIONED" &&
                  !window.confirm(
                    "Remove this reported content from the community? The record will be retained.",
                  )
                )
                  return;
                try {
                  await api(`/admin/reports/${report._id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ status }),
                  });
                  renderModeration(communityId);
                } catch (error) {
                  showError(error);
                }
              }),
            ),
          );
        row.append(td);
        return row;
      });
      content.append(
        filtered.length
          ? table(
              [
                "Reporter",
                "Type",
                "Reason",
                "Description",
                "Reported content",
                "Status",
                "Created",
                "Reviewed by",
                "Reviewed",
                "Actions",
              ],
              rows,
            )
          : empty("No reports to review."),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  async function renderResources(page = 1, filters = {}) {
    const content = shell("resources"),
      heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", "Resources"),
      button("Add resource", () => openResourceDialog(), "is-primary"),
    );
    content.append(heading);
    const form = el("form", "admin-filter-form"),
      q = el("input");
    q.name = "q";
    q.placeholder = "Search resources";
    q.value = filters.q || "";
    const type = el("select");
    type.name = "type";
    type.append(new Option("All types", ""));
    [
      "SYLLABUS",
      "PYQ",
      "MOCK_TEST",
      "STUDY_MATERIAL",
      "HOW_TO_APPLY",
      "OTHER",
    ].forEach((x) => type.append(new Option(x, x)));
    type.value = filters.type || "";
    const submit = el("button", "admin-button", "Search");
    submit.type = "submit";
    form.append(q, type, submit);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      renderResources(1, Object.fromEntries(new FormData(form)));
    });
    content.append(form);
    try {
      const { data, pagination } = await api(
        `/admin/resources?${params({ ...filters, page, limit: 20 })}`,
      );
      const rows = data.map((item) => {
        const row = el("tr");
        row.append(
          el("td", "", item.title),
          el("td", "", item.type),
          el("td", "", item.sourceType || "—"),
          el("td", "", item.board?.name || "—"),
          el("td", "", item.author?.name || "—"),
          el("td", "", item.job?.title || "—"),
          el("td", "", item.active ? "Active" : "Inactive"),
        );
        const td = el("td");
        td.append(
          button("Edit", () => openResourceDialog(item)),
          button(item.active ? "Deactivate" : "Activate", async () => {
            try {
              await api(`/admin/resources/${item._id}/active`, {
                method: "PATCH",
                body: JSON.stringify({ active: !item.active }),
              });
              renderResources(page, filters);
            } catch (error) {
              showError(error);
            }
          }),
        );
        if (state.user.role === "SUPER_ADMIN")
          td.append(
            button(
              "Delete permanently",
              async () => {
                if (
                  !window.confirm(
                    `Permanently delete resource “${item.title}”? Deletion is allowed only when no job or community references it and it has no externally stored file. Otherwise deactivate it to preserve references and files.`,
                  )
                )
                  return;
                try {
                  await api(`/admin/resources/${item._id}`, {
                    method: "DELETE",
                  });
                  renderResources(page, filters);
                } catch (error) {
                  showError(error);
                }
              },
              "is-danger",
            ),
          );
        row.append(td);
        return row;
      });
      content.append(
        data.length
          ? table(
              [
                "Title",
                "Type",
                "Source",
                "Board",
                "Author",
                "Job",
                "Status",
                "Actions",
              ],
              rows,
            )
          : empty("No resources found."),
        paginationBar(pagination, (next) => renderResources(next, filters)),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  async function renderFAQs() {
    const content = shell("faqs"),
      heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", "FAQs"),
      button("Add FAQ", () => openFaqEditor(), "is-primary"),
    );
    content.append(heading);
    try {
      const { data } = await api("/faqs?active=false&page=1&limit=100");
      const rows = data.map((item) => {
        const row = el("tr");
        row.append(
          el("td", "", String(item.order)),
          el("td", "", item.question),
          el("td", "", item.answer),
          el("td", "", item.active ? "Active" : "Inactive"),
        );
        const td = el("td");
        td.append(
          button("Edit", () => openFaqEditor(item)),
          button(item.active ? "Deactivate" : "Activate", async () => {
            try {
              await api(`/faqs/${item._id}`, {
                method: "PATCH",
                body: JSON.stringify({ active: !item.active }),
              });
              renderFAQs();
            } catch (error) {
              showError(error);
            }
          }),
        );
        if (state.user.role === "SUPER_ADMIN")
          td.append(
            button(
              "Delete permanently",
              async () => {
                if (
                  !window.confirm(`Permanently delete FAQ “${item.question}”?`)
                )
                  return;
                try {
                  await api(`/admin/faqs/${item._id}`, { method: "DELETE" });
                  renderFAQs();
                } catch (error) {
                  showError(error);
                }
              },
              "is-danger",
            ),
          );
        row.append(td);
        return row;
      });
      content.append(
        data.length
          ? table(["Order", "Question", "Answer", "Status", "Actions"], rows)
          : empty("No FAQs yet."),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  function openFaqEditor(item = {}) {
    const dialog = el("dialog", "admin-dialog"),
      form = el("form", "admin-job-form");
    field(form, "Question", "question", "text", item.question || "", {
      required: true,
    });
    field(form, "Answer", "answer", "textarea", item.answer || "", {
      required: true,
      rows: 5,
    });
    field(form, "Order", "order", "number", item.order ?? 0);
    const active = el("input");
    active.type = "checkbox";
    active.checked = item.active !== false;
    const label = el("label", "admin-field");
    label.append(el("span", "", "Active"), active);
    form.append(label);
    const feedback = el("div", "admin-form-feedback"),
      save = el("button", "admin-button is-primary", "Save FAQ");
    save.type = "submit";
    form.append(
      save,
      button("Cancel", () => dialog.close()),
      feedback,
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const value = Object.fromEntries(new FormData(form));
      const body = {
        question: value.question,
        answer: value.answer,
        order: Number(value.order || 0),
        active: active.checked,
      };
      try {
        await api(item._id ? `/faqs/${item._id}` : "/faqs", {
          method: item._id ? "PATCH" : "POST",
          body: JSON.stringify(body),
        });
        dialog.close();
        renderFAQs();
      } catch (error) {
        feedback.replaceChildren(notice(error.message, "is-error"));
      }
    });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  async function renderNotifications() {
    const content = shell("notifications"),
      heading = el("div", "admin-page-heading");
    heading.append(
      el("h1", "", "Notifications"),
      button(
        "Create notification",
        () => openNotificationEditor(),
        "is-primary",
      ),
    );
    content.append(heading);
    try {
      const { data } = await api("/admin/notifications");
      const rows = data.map((item) => {
        const row = el("tr");
        row.append(
          el("td", "", item.title),
          el("td", "", item.type),
          el("td", "", item.message || "—"),
          el("td", "", item.published ? "Published" : "Draft"),
          el("td", "", formatDate(item.createdAt)),
        );
        const td = el("td");
        td.append(
          button("Edit", () => openNotificationEditor(item)),
          button(item.published ? "Unpublish" : "Publish", async () => {
            try {
              await api(`/admin/notifications/${item._id}`, {
                method: "PATCH",
                body: JSON.stringify({ published: !item.published }),
              });
              renderNotifications();
            } catch (error) {
              showError(error);
            }
          }),
        );
        if (state.user.role === "SUPER_ADMIN" && !item.published)
          td.append(
            button(
              "Delete permanently",
              async () => {
                if (
                  !window.confirm(
                    `Permanently delete notification draft “${item.title}”?`,
                  )
                )
                  return;
                try {
                  await api(`/admin/notifications/${item._id}`, {
                    method: "DELETE",
                  });
                  renderNotifications();
                } catch (error) {
                  showError(error);
                }
              },
              "is-danger",
            ),
          );
        row.append(td);
        return row;
      });
      content.append(
        data.length
          ? table(
              ["Title", "Type", "Message", "State", "Created", "Actions"],
              rows,
            )
          : empty("No global notifications."),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  function openNotificationEditor(item = {}) {
    const dialog = el("dialog", "admin-dialog"),
      form = el("form", "admin-job-form");
    field(form, "Title", "title", "text", item.title || "", { required: true });
    field(form, "Type", "type", "text", item.type || "GENERAL", {
      required: true,
    });
    field(form, "Message", "message", "textarea", item.message || "", {
      rows: 4,
    });
    const feedback = el("div", "admin-form-feedback"),
      save = el("button", "admin-button is-primary", "Save draft");
    save.type = "submit";
    form.append(
      save,
      button("Cancel", () => dialog.close()),
      feedback,
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      try {
        if (item._id)
          await api(`/admin/notifications/${item._id}`, {
            method: "PATCH",
            body: JSON.stringify(values),
          });
        else
          await api("/admin/notifications", {
            method: "POST",
            body: JSON.stringify(values),
          });
        dialog.close();
        renderNotifications();
      } catch (error) {
        feedback.replaceChildren(notice(error.message, "is-error"));
      }
    });
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }
  async function renderSocialLinks() {
    const main = shell("social");
    main.append(el("h1", "", "Social Links"), el("p", "", "Paste the full https:// link for each channel. Leave a box empty to show that icon as “coming soon”. Visitors see changes within a few minutes."));
    const { data } = await api("/site-links", { cache: "no-store" });
    const form = el("form", "admin-job-form");
    const fields = [["whatsapp", "WhatsApp channel", "https://whatsapp.com/channel/…"], ["telegram", "Telegram channel", "https://t.me/…"], ["youtube", "YouTube", "https://youtube.com/@…"], ["instagram", "Instagram", "https://instagram.com/…"], ["facebook", "Facebook", "https://facebook.com/…"], ["x", "X", "https://x.com/…"], ["linkedin", "LinkedIn", "https://linkedin.com/company/…"]];
    const inputs = fields.map(([key, label, example]) => {
      const wrap = el("label", "admin-field", label);
      const input = el("input");
      input.type = "url"; input.name = key; input.placeholder = example; input.value = data?.[key] || "";
      wrap.append(input); form.append(wrap);
      return input;
    });
    const status = el("p", "");
    status.setAttribute("role", "status");
    const save = el("button", "admin-button is-primary", "Save links");
    save.type = "submit";
    form.append(save, status);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      save.disabled = true; status.textContent = "Saving…";
      try {
        await api("/site-links", { method: "PUT", body: JSON.stringify(Object.fromEntries(inputs.map((input) => [input.name, input.value.trim()]))) });
        status.textContent = "Saved.";
      } catch (error) { status.textContent = error.message || "Could not save the links."; }
      finally { save.disabled = false; }
    });
    main.append(form);
  }
  async function renderAudit() {
    const content = shell("audit"),
      heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Audit Log"));
    content.append(heading);
    try {
      const { data, pagination } = await api(
        `/admin/audit-log?page=${state.page}&limit=30`,
      );
      const rows = data.map((item) => {
        const row = el("tr");
        row.append(
          el("td", "", formatDate(item.createdAt)),
          el("td", "", item.actor?.name || "—"),
          el("td", "", item.actorRole || "—"),
          el("td", "", item.action),
          el("td", "", item.targetType || "—"),
          el("td", "", item.targetId || "—"),
          el("td", "", item.summary || "—"),
        );
        return row;
      });
      content.append(
        data.length
          ? table(
              ["When", "Actor", "Role", "Action", "Target", "ID", "Summary"],
              rows,
            )
          : empty("No admin activity recorded."),
        paginationBar(pagination, (next) => {
          state.page = next;
          renderAudit();
        }),
      );
    } catch (error) {
      content.append(notice(error.message, "is-error"));
    }
  }
  // Mock tests: copy prompt -> paste AI answer -> check every question -> save or publish.
  async function renderMockTests() {
    const F = window.SetBGetMockFormat;
    const content = shell("mock-tests");
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Mock Tests"));
    content.append(heading);
    if (!F) { content.append(notice("The mock test script did not load. Refresh the page.", "is-error")); return; }
    let saved = [], parsed = null;
    const exams = await fetch("/data/exam-catalogue.json").then((r) => r.json()).then((data) => data.categories.flatMap((c) => c.exams)).catch(() => []);
    const layout = el("div", "admin-paste"), left = el("section", "admin-paste-input"), right = el("section", "admin-paste-output");
    layout.append(left, right);
    const step = (title, text) => { const box = el("div", "admin-paste-step"); box.append(el("h2", "", title), el("p", "admin-muted", text)); left.append(box); return box; };
    const promptStep = step("1. Copy the AI prompt", "Then tell the AI the exam, sections and number of questions.");
    const promptStatus = el("span", "admin-muted");
    promptStep.append(button("Copy AI prompt", async () => {
      try {
        const { data } = await api("/mock-tests/admin/ai-prompt");
        try { await navigator.clipboard.writeText(data.prompt); promptStatus.textContent = " Copied."; }
        catch { const box = el("textarea", "admin-paste-prompt"); box.value = data.prompt; box.readOnly = true; promptStep.append(box); box.select(); promptStatus.textContent = " Copy the prompt from the box below."; }
      } catch (error) { promptStatus.textContent = ` ${error.message}`; }
    }, "is-secondary"), promptStatus);
    const pasteStep = step("2. Paste the AI's full answer", "To edit a saved test, choose Edit in the list below. Check every correct answer yourself.");
    const answer = el("textarea", "admin-paste-answer");
    answer.rows = 20; answer.spellcheck = false; answer.setAttribute("aria-label", "AI answer");
    pasteStep.append(answer);
    const scheduleStep = step("3. Schedule", "Daily opens for that whole day. Weekly opens at the start time for the hours you set. India time.");
    const kind = el("select");
    [["practice", "Practice (any time)"], ["daily", "Daily challenge"], ["weekly", "Weekly contest"]].forEach(([value, text]) => kind.append(new Option(text, value)));
    const date = el("input"); date.type = "date";
    const startTime = el("input"); startTime.type = "time"; startTime.value = "10:00";
    const hours = el("input"); hours.type = "number"; hours.min = "1"; hours.max = "48"; hours.value = "12";
    const labelled = (text, control) => { const wrap = el("label", "admin-field"); wrap.append(el("span", "", text), control); scheduleStep.append(wrap); return wrap; };
    labelled("Type", kind);
    const dateRow = labelled("Date", date), timeRow = labelled("Start time", startTime), hoursRow = labelled("Open for (hours)", hours);
    const showSchedule = () => { dateRow.hidden = kind.value === "practice"; timeRow.hidden = hoursRow.hidden = kind.value !== "weekly"; };
    kind.addEventListener("change", showSchedule);
    showSchedule();
    const schedule = () => ({ kind: kind.value, date: kind.value === "practice" ? "" : date.value, ...(kind.value === "weekly" ? { startTime: startTime.value, windowHours: Number(hours.value) } : {}) });
    // Build a test from questions already saved in other tests.
    const bankBox = el("details", "admin-paste-extras");
    bankBox.append(el("summary", "", "Or build from the question bank"));
    const bankBody = el("div", "admin-paste-extras-fields");
    bankBox.append(bankBody);
    left.prepend(bankBox);
    function renderBank() {
      const bank = F.questionBank(saved);
      bankBody.replaceChildren();
      if (!bank.size) { bankBody.append(el("p", "admin-muted", "Save a test first. Its questions then appear here.")); return; }
      bankBody.append(el("p", "admin-muted", "Choose how many questions to take from each topic. The new test appears in the box below for you to check."));
      const title = field(bankBody, "Title of the new test", "bankTitle", "text", "");
      const examPick = el("select");
      examPick.setAttribute("aria-label", "Exam");
      exams.forEach((name) => examPick.append(new Option(name, name)));
      const minutes = field(bankBody, "Duration (minutes)", "bankMinutes", "number", 15, { min: 1, max: 300 });
      bankBody.append(examPick);
      const inputs = [...bank].map(([topic, list]) => [topic, field(bankBody, `${topic} (${list.length} available)`, "bankCount", "number", 0, { min: 0, max: list.length })]);
      bankBody.append(button("Build test", () => {
        const counts = Object.fromEntries(inputs.map(([topic, input]) => [topic, Number(input.value) || 0]));
        const sections = F.buildFromBank(bank, counts);
        if (title.value.trim().length < 3 || !sections.length) { feedback.replaceChildren(notice("Give a title and choose at least one question.", "is-error")); return; }
        const slug = `${title.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60)}-${Date.now().toString(36)}`;
        answer.value = F.toAnswer({ title: title.value.trim(), slug, exam: examPick.value, durationMinutes: Number(minutes.value) || 15, marksCorrect: 2, negativeMarks: 0.5, instructions: [], sections });
        feedback.replaceChildren(notice("Built from the question bank. Check it, then save or publish.", "is-success"));
        refresh();
      }, "is-secondary"));
    }
    const checks = el("div", "admin-paste-checks"), preview = el("div", "admin-paste-preview");
    right.append(el("h2", "", "Checks"), checks, el("h2", "", "Preview"), preview);
    const feedback = el("div", "admin-form-feedback"), actions = el("div", "admin-form-actions");
    const draft = button("Save as draft", () => submit(false), "is-secondary"), publish = button("Publish", () => submit(true), "is-primary");
    actions.append(draft, publish);
    const history = el("section", "admin-section");
    const reported = el("section", "admin-section");
    content.append(layout, feedback, actions, history, reported);
    async function loadReports() {
      reported.replaceChildren(el("h2", "", "Reported questions"));
      try {
        const { data } = await api("/mock-tests/admin/reports");
        if (!data.length) reported.append(el("p", "admin-muted", "No open reports."));
        data.forEach((item) => {
          const row = el("div", "admin-list-row");
          row.append(el("strong", "", `${item.slug}, question ${item.question + 1}`), el("span", "", `${item.text} — “${item.reason}”`),
            button("Mark resolved", async () => {
              try { await api(`/mock-tests/admin/reports/${item._id}/resolve`, { method: "POST" }); await loadReports(); }
              catch (error) { feedback.replaceChildren(notice(error.message, "is-error")); }
            }, "is-secondary"));
          reported.append(row);
        });
      } catch (error) { reported.append(notice(error.message, "is-error")); }
    }
    loadReports();
    function refresh() {
      parsed = F.parseAnswer(answer.value, { exams });
      if (parsed.test && saved.some((item) => item.slug === parsed.test.slug)) parsed.warnings.push(`A test with the address "${parsed.test.slug}" exists. Saving replaces it.`);
      checks.replaceChildren();
      const list = (items, cls, title) => {
        if (!items.length) return;
        const box = el("div", `admin-paste-list ${cls}`), ul = el("ul");
        items.forEach((item) => ul.append(el("li", "", item)));
        box.append(el("strong", "", `${title} (${items.length})`), ul);
        checks.append(box);
      };
      list(parsed.errors, "is-error", "Fix before saving");
      list(parsed.warnings, "is-warning", "Check these");
      if (!parsed.errors.length && !parsed.warnings.length) checks.append(el("div", "admin-paste-list is-ok", "All checks passed."));
      preview.replaceChildren();
      parsed.test?.sections.forEach((section) => {
        preview.append(el("h2", "", section.name));
        section.questions.forEach((q, i) => {
          const card = el("article", "admin-daily-card"), ol = el("ol");
          ol.type = "A";
          q.options.forEach((option, n) => ol.append(el("li", "", n === q.answer ? `${option}  ✓ correct` : option)));
          card.append(el("h3", "", `${i + 1}. ${q.text}`));
          if (q.image) { const img = el("img", "admin-question-image"); img.src = q.image; img.alt = "Question figure"; card.append(img); }
          card.append(ol, el("p", "admin-muted", q.explanation));
          preview.append(card);
        });
      });
    }
    async function submit(makePublic) {
      refresh();
      feedback.replaceChildren();
      if (parsed.errors.length) return feedback.replaceChildren(notice("Fix the errors in Checks first.", "is-error"));
      if (kind.value !== "practice" && !date.value) return feedback.replaceChildren(notice("Choose the date for this daily or weekly test.", "is-error"));
      draft.disabled = publish.disabled = true;
      try {
        await api("/mock-tests/admin", { method: "PUT", body: JSON.stringify({ ...parsed.test, ...schedule(), published: makePublic }) });
        await load();
        refresh();
        feedback.replaceChildren(notice(makePublic ? "Published." : "Saved as draft.", "is-success"));
      } catch (error) { feedback.replaceChildren(notice(validationMessage(error), "is-error")); }
      finally { draft.disabled = publish.disabled = false; }
    }
    async function load() {
      history.replaceChildren(el("h2", "", "Saved tests"));
      try {
        saved = (await api("/mock-tests/admin/list")).data;
        renderBank();
        if (!saved.length) history.append(el("p", "admin-muted", "No tests yet."));
        saved.forEach((item) => {
          const row = el("div", "admin-list-row");
          const total = item.sections.reduce((n, s) => n + s.questions.length, 0);
          row.append(el("strong", "", item.title), statusBadge(item.published ? "PUBLISHED" : "DRAFT"), el("span", "", `${item.kind && item.kind !== "practice" ? `${item.kind} ${item.date} · ` : ""}${total} questions · ${item.durationMinutes} min`),
            button("Edit", () => { answer.value = F.toAnswer(item); kind.value = item.kind || "practice"; date.value = item.date || ""; startTime.value = item.startTime || "10:00"; hours.value = item.windowHours || 12; showSchedule(); feedback.replaceChildren(notice(`Editing ${item.title}.`)); refresh(); answer.scrollIntoView({ block: "center" }); }, "is-secondary"),
            button("Delete", async () => {
              if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
              try { await api(`/mock-tests/admin/${encodeURIComponent(item.slug)}`, { method: "DELETE" }); await load(); refresh(); }
              catch (error) { feedback.replaceChildren(notice(error.message, "is-error")); }
            }, "is-secondary"));
          history.append(row);
        });
      } catch (error) { history.append(notice(error.message, "is-error")); }
    }
    let timer;
    answer.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(refresh, 300); });
    await load();
    refresh();
  }
  // Daily Learning: copy prompt -> paste AI answer -> check -> preview -> save or publish.
  async function renderDailyLearning() {
    const F = window.SetBGetDailyFormat;
    const content = shell("daily-learning");
    const heading = el("div", "admin-page-heading");
    heading.append(el("h1", "", "Daily Learning"));
    content.append(heading);
    if (!F) { content.append(notice("The Daily Learning script did not load. Refresh the page.", "is-error")); return; }
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    let saved = [], usedWords = new Map(), parsed = null;

    const layout = el("div", "admin-paste"), left = el("section", "admin-paste-input"), right = el("section", "admin-paste-output");
    layout.append(left, right);
    const history = el("section", "admin-section");
    const step = (number, title, text) => {
      const box = el("div", "admin-paste-step");
      box.append(el("h2", "", `${number}. ${title}`), el("p", "admin-muted", text));
      left.append(box);
      return box;
    };
    const promptStep = step(1, "Copy the AI prompt", "It asks for current affairs and 10 words per day in the right format.");
    const promptStatus = el("span", "admin-muted");
    promptStep.append(button("Copy AI prompt", async () => {
      try {
        const { data } = await api("/daily-learning/admin/ai-prompt");
        try { await navigator.clipboard.writeText(data.prompt); promptStatus.textContent = " Copied."; }
        catch {
          const box = el("textarea", "admin-paste-prompt");
          box.value = data.prompt; box.readOnly = true; promptStep.append(box); box.select();
          promptStatus.textContent = " Copy the prompt from the box below.";
        }
      } catch (error) { promptStatus.textContent = ` ${error.message}`; }
    }, "is-secondary"), promptStatus);
    step(2, "Ask the AI", "Paste the prompt into any AI with the day's news sources, and say which date or dates you want.");
    const pasteStep = step(3, "Paste the AI's full answer", "One day or several. To edit a saved day, choose Edit in the list below.");
    const answer = el("textarea", "admin-paste-answer");
    answer.rows = 20; answer.spellcheck = false; answer.setAttribute("aria-label", "AI answer");
    pasteStep.append(answer);

    const checks = el("div", "admin-paste-checks"); checks.setAttribute("aria-live", "polite");
    const preview = el("div", "admin-paste-preview");
    right.append(el("h2", "", "Checks"), checks, el("h2", "", "Preview"), preview);
    const feedback = el("div", "admin-form-feedback");
    const actions = el("div", "admin-form-actions admin-paste-actions");
    const draft = button("Save as draft", () => submit(false), "is-secondary");
    const publish = button("Publish", () => submit(true), "is-primary");
    actions.append(draft, publish);
    content.append(layout, feedback, actions, history);

    function imageControls(item) {
      const wrap = el("div", "admin-daily-image");
      if (item.imageUrl) { const img = el("img"); img.src = item.imageUrl; img.alt = ""; wrap.append(img); }
      const apply = (url) => { item.imageUrl = url; answer.value = F.toAnswer(parsed.days); refresh(); };
      const url = el("input"); url.type = "url"; url.placeholder = "Image link (https, optional)"; url.value = item.imageUrl || "";
      url.setAttribute("aria-label", "Image link");
      url.addEventListener("change", () => apply(url.value.trim()));
      const file = el("input"); file.type = "file"; file.accept = "image/png,image/jpeg,image/webp"; file.setAttribute("aria-label", "Upload image");
      file.addEventListener("change", async () => {
        const chosen = file.files?.[0];
        if (!chosen) return;
        if (chosen.size > 4194304) { feedback.replaceChildren(notice("Choose an image smaller than 4 MB.", "is-error")); return; }
        const body = new FormData(); body.append("image", chosen);
        try { const result = await api("/daily-learning/admin/upload-image", { method: "POST", body }); apply(result.data.url); }
        catch (error) { feedback.replaceChildren(notice(error.message, "is-error")); }
      });
      wrap.append(url, file);
      return wrap;
    }
    function renderPreview() {
      preview.replaceChildren();
      if (!parsed.days.length) { preview.append(el("p", "admin-muted", "The preview appears once the answer is pasted.")); return; }
      parsed.days.forEach((day) => {
        preview.append(el("h2", "", day.date || "No date"));
        day.currentAffairs.forEach((item) => {
          const card = el("article", "admin-daily-card");
          card.append(el("h3", "", item.title), el("p", "", item.summary));
          if (item.whyItMatters) card.append(el("p", "", `Why it matters: ${item.whyItMatters}`));
          if (item.importantTakeaways.length) { const list = el("ul"); item.importantTakeaways.forEach((x) => list.append(el("li", "", x))); card.append(list); }
          card.append(el("p", "admin-muted", `Source: ${item.source || "not given"} ${item.sourceUrl}`), imageControls(item));
          preview.append(card);
        });
        day.vocabulary.forEach((item) => {
          const card = el("article", "admin-daily-card");
          card.append(el("h3", "", item.word), el("p", "", item.meaning), el("p", "admin-muted", item.example), imageControls(item));
          preview.append(card);
        });
      });
    }
    function refresh() {
      parsed = F.parseAnswer(answer.value, { usedWords });
      checks.replaceChildren();
      const list = (items, cls, title) => {
        if (!items.length) return;
        const box = el("div", `admin-paste-list ${cls}`), ul = el("ul");
        items.forEach((item) => ul.append(el("li", "", item)));
        box.append(el("strong", "", `${title} (${items.length})`), ul);
        checks.append(box);
      };
      parsed.days.forEach((day) => {
        const existing = saved.find((item) => item.date === day.date && !item.isResearchSeed);
        if (existing) parsed.warnings.push(`${day.date} already has a ${existing.published ? "published" : "draft"} entry. Saving replaces it.`);
      });
      list(parsed.errors, "is-error", "Fix before saving");
      list(parsed.warnings, "is-warning", "Check these");
      if (!parsed.errors.length && !parsed.warnings.length) checks.append(el("div", "admin-paste-list is-ok", "All checks passed."));
      renderPreview();
    }
    async function submit(makePublic) {
      refresh();
      feedback.replaceChildren();
      const fail = (message) => feedback.replaceChildren(notice(message, "is-error"));
      if (parsed.errors.length) return fail("Fix the errors in Checks first.");
      if (makePublic && parsed.days.some((day) => day.vocabulary.length !== 10)) return fail("Publishing needs exactly 10 words for every day.");
      const replaced = parsed.days.filter((day) => saved.some((item) => item.date === day.date && item.published));
      if (!makePublic && replaced.length && !window.confirm(`Saving as draft will hide the published cards for ${replaced.map((d) => d.date).join(", ")}. Continue?`)) return;
      if (makePublic && parsed.days.length > 1 && !window.confirm(`Publish ${parsed.days.length} days? Check every source first.`)) return;
      draft.disabled = publish.disabled = true;
      const done = [];
      try {
        for (const day of parsed.days) {
          await api("/daily-learning/admin", { method: "PUT", body: JSON.stringify({ ...day, published: makePublic }) });
          done.push(day.date);
        }
        await loadHistory();
        refresh();
        feedback.replaceChildren(notice(`${makePublic ? "Published" : "Saved as draft"}: ${done.join(", ")}.`, "is-success"));
      } catch (error) {
        fail(`${done.length ? `Saved ${done.join(", ")}. Then: ` : ""}${validationMessage(error)}`);
        await loadHistory();
      } finally { draft.disabled = publish.disabled = false; }
    }
    async function loadHistory() {
      history.replaceChildren(el("h2", "", "Saved days"));
      try {
        saved = (await api("/daily-learning/admin/list")).data;
        usedWords = new Map();
        saved.filter((item) => !item.isResearchSeed).forEach((item) => item.vocabulary.forEach((w) => usedWords.set(String(w.word).toLowerCase(), item.date)));
        if (!saved.length) history.append(el("p", "admin-muted", "Nothing saved yet."));
        saved.forEach((item) => {
          const row = el("div", "admin-list-row");
          row.append(el("strong", "", item.date), statusBadge(item.published ? "PUBLISHED" : "DRAFT"),
            el("span", "", `${item.currentAffairs.length} stories · ${item.vocabulary.length} words`),
            button("Edit", () => {
              // Reuse the cleaner so database ids and old fields are left out.
              answer.value = F.toAnswer(F.parseAnswer(JSON.stringify({ days: [item] })).days);
              feedback.replaceChildren(notice(`Editing ${item.date}.`));
              refresh();
              answer.scrollIntoView({ block: "center" });
            }, "is-secondary"));
          history.append(row);
        });
      } catch (error) { history.append(notice(error.message, "is-error")); }
    }
    let timer;
    answer.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(refresh, 300); });
    answer.placeholder = `\`\`\`json\n{ "days": [ { "date": "${today}", "currentAffairs": [ … ], "vocabulary": [ … ] } ] }\n\`\`\``;
    await loadHistory();
    refresh();
  }
  async function renderRoute() {
    const p = state.path;
    const admin = ["ADMIN", "SUPER_ADMIN"].includes(state.user.role);
    const author = state.user.role === "AUTHOR";
    const authorHome = p === "/admin";
    const authorJobs =
      p === "/admin/jobs" ||
      p === "/admin/jobs/new" ||
      [
        "/admin/jobs/drafts",
        "/admin/jobs/pending",
        "/admin/jobs/rejected",
        "/admin/jobs/published",
      ].includes(p) ||
      /^\/admin\/jobs\/[^/]+\/edit$/.test(p);
    const authorWorkspace = [
      "/admin/resources",
      "/admin/profile",
      "/admin/account",
    ].includes(p);
    if (!admin && !(author && (authorHome || authorJobs || authorWorkspace))) {
      gate(
        403,
        "403 · Access denied",
        "This page is available only to authorized administrators or authors for their own jobs.",
      );
      return;
    }
    if (p === "/admin") {
      await renderDashboard();
    } else if (
      [
        "/admin/jobs",
        "/admin/jobs/review",
        "/admin/jobs/drafts",
        "/admin/jobs/pending",
        "/admin/jobs/rejected",
        "/admin/jobs/published",
      ].includes(p)
    )
      await renderJobs(1, {});
    else if (p === "/admin/jobs/new") await renderPasteEditor("new");
    else if (/^\/admin\/jobs\/[^/]+\/edit$/.test(p))
      await renderPasteEditor(decodeURIComponent(p.split("/")[3]));
    else if (p === "/admin/resources" && author) await renderAuthorResources();
    else if (p === "/admin/resources" && admin) await renderResources();
    else if (p === "/admin/profile" && author) await renderAuthorProfile();
    else if (p === "/admin/account") await renderAccount();
    else if (p === "/admin/job-discovery") await renderDiscoveries();
    else if (p === "/admin/recruitment-sources") await renderSources();
    else if (p === "/admin/boards") await renderBoards();
    else if (p === "/admin/users") await renderPeople("users");
    else if (p === "/admin/authors") await renderPeople("authors");
    else if (p === "/admin/communities") await renderCommunities();
    else if (p === "/admin/notifications") await renderNotifications();
    else if (p === "/admin/faqs") await renderFAQs();
    else if (p === "/admin/daily-learning") await renderDailyLearning();
    else if (p === "/admin/mock-tests") await renderMockTests();
    else if (p === "/admin/social-links" && state.user.role === "SUPER_ADMIN")
      await renderSocialLinks();
    else if (p === "/admin/audit-log" && state.user.role === "SUPER_ADMIN")
      await renderAudit();
    else if (p === "/admin/staff" && state.user.role === "SUPER_ADMIN")
      await renderPeople("staff");
    else if (p === "/admin/boards/new") await renderBoardEditor("new");
    else if (/^\/admin\/boards\/[^/]+\/edit$/.test(p))
      await renderBoardEditor(decodeURIComponent(p.split("/")[3]));
    else {
      if (p === "/admin/audit-log" || p === "/admin/staff" || p === "/admin/social-links")
        gate(
          403,
          "403 · Access denied",
          "This area is available only to Super Admins.",
        );
      else
        gate(
          404,
          "404 · Page not found",
          "This admin page is not part of the current dashboard foundation.",
        );
    }
  }
  function navigate(path) {
    if (!path.startsWith("/admin")) return;
    const normalized = path.replace(/\/+$/, "") || "/admin";
    if (normalized === state.path) return;
    history.pushState({}, "", normalized);
    state.path = normalized;
    state.page = 1;
    state.filters = {};
    renderRoute();
  }
  window.addEventListener("popstate", () => {
    state.path = window.location.pathname.replace(/\/+$/, "") || "/admin";
    state.page = 1;
    state.filters = {};
    if (state.user) renderRoute();
  });
  async function start() {
    state.path = window.location.pathname.replace(/\/+$/, "") || "/admin";
    root.replaceChildren(el("main", "admin-gate", "Loading..."));
    try {
      const { data } = await api("/users/me");
      state.user = data.user;
      await renderRoute();
    } catch (error) {
      if (error.status === 401) {
        gate(401, "Sign in required", "Please sign in to create a job.");
      } else if (error.status) {
        gate(403, "403 · Access denied", "Your account cannot open this page.");
      } else {
        gate(500, "Unable to load your account", "Please try again.");
      }
    }
  }
  start();
})();
