// The words of a PDF into a Word file (and a text file), in this browser.
(() => {
const { T, $, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openPdf, baseName } = window.SetBGetPages;
const { paragraphs } = window.SetBGetPdfText;

const state = { file: null, bytes: null };
const status = (text) => { $("#p2wStatus").textContent = text; };
const say = (text) => { const summary = $("#p2wSummary"); summary.dataset.t = ""; summary.textContent = text; };
dropTarget($("#p2wFile").closest("label"), $("#p2wFile"), async ([file]) => {
  Object.assign(state, { file, bytes: new Uint8Array(await file.arrayBuffer()) });
  $("#p2wEmpty").hidden = true;
  const label = $("#p2wInfo");
  label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
  label.hidden = false;
  $("#p2wDownload").hidden = true;
  $("#p2wTxt").hidden = true;
  $("#p2wRun").disabled = false;
  status("");
});
$("#p2wRun").addEventListener("click", async () => {
  if (!state.bytes) return;
  const file = state.file;
  $("#p2wRun").disabled = true;
  $("#p2wDownload").hidden = true;
  $("#p2wTxt").hidden = true;
  let pdf = null;
  try {
    pdf = await openPdf(state.bytes);
    const out = [];
    for (let n = 1; n <= pdf.count; n++) {
      status(T("p2wPage", { n, total: pdf.count }));
      const page = await pdf.doc.getPage(n);
      const found = paragraphs((await page.getTextContent()).items);
      page.cleanup();
      found.forEach((text, index) => out.push({ text, pageBreak: n > 1 && index === 0 }));
    }
    if (!out.length) { status(""); say(T("p2wNoText")); return; }
    const result = await pdfJob("makeDocx", null, { paragraphs: out });
    if (state.file !== file) return;
    const name = baseName(file.name);
    const docx = $("#p2wDownload");
    docx.href = setUrl("p2w", new Blob([result.bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
    docx.download = `${name}.docx`;
    docx.hidden = false;
    const txt = $("#p2wTxt");
    txt.href = setUrl("p2w-txt", new Blob([out.map((item) => item.text).join("\n\n")], { type: "text/plain;charset=utf-8" }));
    txt.download = `${name}.txt`;
    txt.hidden = false;
    say(T("p2wDone", { n: out.length, pages: pdf.count }));
    status("");
  } catch (error) {
    console.error("PDF to Word failed:", error);
    status("");
    say(pdfError(error));
  } finally { pdf?.close(); $("#p2wRun").disabled = false; }
});
offerSave($("#p2wDownload"), "p2w", () => "document");
})();
