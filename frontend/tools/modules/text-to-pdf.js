// Typed or pasted text into a PDF, in this browser.
(() => {
const { T, $, $$, kb, setUrl, clearPreview, showPdfPreview, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError } = window.SetBGetPages;

const state = { size: 12 };
const status = (text) => { $("#ttpStatus").textContent = text; };
const ready = () => { $("#ttpRun").disabled = !($("#ttpBox").value.trim() || $("#ttpTitleBox").value.trim()); };
$("#ttpBox").addEventListener("input", ready);
$("#ttpTitleBox").addEventListener("input", ready);
$$("[data-ttp-size]").forEach((chip) => chip.addEventListener("click", () => {
  state.size = Number(chip.dataset.ttpSize);
  $$("[data-ttp-size]").forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
}));
$("#ttpRun").addEventListener("click", async () => {
  $("#ttpRun").disabled = true;
  const link = $("#ttpDownload");
  link.hidden = true;
  clearPreview(link);
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("textToPdf", null, { title: $("#ttpTitleBox").value, text: $("#ttpBox").value, size: state.size });
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    link.href = setUrl("textpdf", blob);
    link.download = "document.pdf";
    link.hidden = false;
    showPdfPreview(link, blob);
    status(T("ttpDone", { n: result.pages, size: kb(blob.size) }));
  } catch (error) {
    console.error("Text to PDF failed:", error);
    status(error?.code === "fonts" ? T("pdfErrLoad") : pdfError(error));
  } finally { ready(); }
});
offerSave($("#ttpDownload"), "textpdf", () => "document");
})();
