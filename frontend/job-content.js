(() => {
  const t = (key, values) => window.SetBGetI18n?.t(key, values) ?? key;
  const safeUrl = (value) => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
        ? url.href
        : null;
    } catch {
      return null;
    }
  };
  const documentTags = new Set([
    "p",
    "h1",
    "h2",
    "h3",
    "ul",
    "ol",
    "li",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "blockquote",
    "hr",
    "strong",
    "em",
    "u",
    "s",
    "a",
    "span",
    "div",
    "br",
  ]);
  const slug = (value) =>
    String(value || "section")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "section";
  // Renders the job article (document nodes produced from the pasted Markdown)
  // with a table of contents built from its headings. Text is set with
  // textContent and only http(s) links are kept, so the article cannot inject HTML.
  function renderDocument(nodes, options = {}) {
    const root = document.createElement("div");
    root.className = options.className || "job-document";
    const toc = [], used = new Set();
    const nodeText = (item) => item?.text || (item?.content || []).map(nodeText).join("");
    function build(item) {
      if (!item || !documentTags.has(item.type)) return null;
      const node = document.createElement(item.type);
      const attrs = item.attrs || {};
      if (/^h[1-3]$/.test(item.type)) {
        let id = /^heading-[a-z0-9-]{1,88}$/.test(attrs.id || "") ? attrs.id : `heading-${slug(nodeText(item))}`;
        let unique = id, n = 2;
        while (used.has(unique)) unique = `${id}-${n++}`;
        used.add(unique);
        node.id = unique;
        toc.push({ id: unique, title: nodeText(item), level: Number(item.type[1]) });
      }
      if (item.type === "a") {
        const href = safeUrl(attrs.href);
        if (!href) return null;
        node.href = href;
        node.rel = "noopener noreferrer";
        node.target = "_blank";
      }
      if (["left", "center", "right"].includes(attrs.align)) node.style.textAlign = attrs.align;
      if (item.text) node.textContent = item.text;
      (item.content || []).forEach((child) => {
        const rendered = build(child);
        if (rendered) node.append(rendered);
      });
      return node;
    }
    (Array.isArray(nodes) ? nodes : []).forEach((item) => {
      const node = build(item);
      if (node) root.append(node);
    });
    const tocEntries = toc.filter((item) => item.title.trim());
    if (tocEntries.length) {
      const nav = document.createElement("nav");
      nav.className = "job-document-toc";
      nav.setAttribute("aria-label", t("jobDetails.tableOfContentsAria"));
      const title = document.createElement("h2");
      title.textContent = t("jobDetails.tableOfContents");
      nav.append(title);
      const list = document.createElement("ul");
      tocEntries.forEach((item) => {
        const li = document.createElement("li");
        li.style.marginInlineStart = `${Math.max(0, item.level - 1) * 1.25}rem`;
        const a = document.createElement("a");
        a.href = `#${item.id}`;
        a.textContent = item.title;
        li.append(a);
        list.append(li);
      });
      nav.append(list);
      root.prepend(nav);
    }
    return root;
  }
  window.JInfoJobContent = { renderDocument };
})();
