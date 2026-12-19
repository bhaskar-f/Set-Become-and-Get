// Compare the words of two PDFs, page by page, in this browser.
(() => {
const { T, $, kb, make, dropTarget } = window.SetBGetToolKit;
const { openPdf } = window.SetBGetPages;
const { diffWords, counts } = window.SetBGetTextDiff;

const state = { a: null, b: null };
const MAX_SHOWN = 40;
const status = (text) => { $("#cmpStatus").textContent = text; };
const say = (text) => { const summary = $("#cmpSummary"); summary.dataset.t = ""; summary.textContent = text; };
function pick(side) {
  dropTarget($(`#cmp${side}`).closest("label"), $(`#cmp${side}`), async ([file]) => {
    state[side.toLowerCase()] = file;
    $(`#cmp${side}Empty`).hidden = true;
    const label = $(`#cmp${side}Info`);
    label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    $("#cmpRun").disabled = !(state.a && state.b);
    $("#cmpPages").replaceChildren();
  });
}
pick("A"); pick("B");

async function pagesOf(file) {
  const pdf = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const texts = [];
    for (let n = 1; n <= pdf.count; n++) {
      const page = await pdf.doc.getPage(n);
      texts.push((await page.getTextContent()).items.map((item) => item.str).join(" "));
      page.cleanup();
    }
    return texts;
  } finally { pdf.close(); }
}
function card(number, ops) {
  const body = make("p", { className: "cmp-text" });
  ops.forEach((op, index) => {
    const part = make(op.type === "ins" ? "ins" : op.type === "del" ? "del" : "span");
    part.textContent = op.text;
    body.append(part, index < ops.length - 1 ? " " : "");
  });
  return make("article", { className: "cmp-page" }, [make("h3", { textContent: T("pageN", { n: number }) }), body]);
}
$("#cmpRun").addEventListener("click", async () => {
  $("#cmpRun").disabled = true;
  $("#cmpPages").replaceChildren();
  status(T("pdfBusy"));
  try {
    const [a, b] = await Promise.all([pagesOf(state.a), pagesOf(state.b)]);
    const total = Math.max(a.length, b.length);
    const cards = [];
    let added = 0, removed = 0, changedPages = 0;
    for (let i = 0; i < total; i++) {
      const ops = diffWords(a[i] ?? "", b[i] ?? "");
      const c = counts(ops);
      if (!c.added && !c.removed) continue;
      changedPages++; added += c.added; removed += c.removed;
      if (cards.length < MAX_SHOWN) cards.push(card(i + 1, ops));
    }
    const noWords = !a.join("").trim() || !b.join("").trim();
    if (noWords) say(T("cmpNoText"));
    else if (!changedPages && a.length === b.length) say(T("cmpSame"));
    else say(T("cmpResult", { pages: changedPages, added, removed }) + (a.length !== b.length ? ` ${T("cmpPageCount", { a: a.length, b: b.length })}` : ""));
    $("#cmpPages").replaceChildren(...cards);
    status(changedPages > MAX_SHOWN ? T("cmpMore", { n: changedPages - MAX_SHOWN }) : "");
  } catch (error) {
    console.error("Compare failed:", error);
    status("");
    say(T("pdfErrUnreadable"));
  } finally { $("#cmpRun").disabled = !(state.a && state.b); }
});
})();
