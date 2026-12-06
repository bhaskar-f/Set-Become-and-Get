// Fill in a PDF form. Runs in this browser; nothing you type is sent anywhere.
(() => {
const { T, $, kb, make, setUrl, clearPreview, showPdfPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, openForTool, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, fields: [] };
const status = (text) => { $("#fillStatus").textContent = text; };
const form = $("#fillFields");

// Field names in PDFs are often like "form1[0].page1[0].name[0]"; show the readable last part.
const label = (name) => (String(name).split(".").pop().replace(/\[\d+\]/g, "").replace(/[_-]+/g, " ").trim() || name);

function inputFor(field, index) {
  const id = `fillField${index}`;
  let input;
  if (field.type === "checkbox") {
    input = make("input", { type: "checkbox", id, checked: field.value });
    return make("label", { className: "tool-check" }, [input, make("span", { textContent: ` ${label(field.name)}` })]);
  }
  if (field.type === "dropdown" || field.type === "radio") {
    input = make("select", { id }, [make("option", { value: "", textContent: "—" }), ...field.options.map((option) => make("option", { value: option, textContent: option }))]);
    input.value = field.value || "";
  } else {
    input = make(field.multiline ? "textarea" : "input", { id, value: field.value || "" });
    if (!field.multiline) input.type = "text";
    if (field.maxLength) input.maxLength = field.maxLength;
  }
  return make("label", { className: "tool-field" }, [make("span", { textContent: label(field.name) }), input]);
}

function resetResult() {
  const link = $("#fillDownload");
  link.hidden = true;
  clearPreview(link);
}
form.addEventListener("input", () => { resetResult(); status(""); });
form.addEventListener("submit", (event) => event.preventDefault());

dropTarget($("#fillFile").closest("label"), $("#fillFile"), async ([file]) => {
  Object.assign(state, { file: null, bytes: null, fields: [] });
  form.hidden = true;
  form.replaceChildren();
  $("#fillFlattenField").hidden = true;
  $("#fillRun").disabled = true;
  resetResult();
  status(T("pdfOpening"));
  try {
    const { bytes, info, pdf } = await openForTool(file);
    pdf.close();
    Object.assign(state, { file, bytes, fields: info.fields });
    $("#fillEmpty").hidden = true;
    const name = $("#fillInfo");
    name.textContent = `${file.name} · ${T("pagesCount", { n: info.pages.length })} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    name.hidden = false;
    const summary = $("#fillSummary");
    summary.dataset.t = "";
    if (!info.fields.length) {
      summary.textContent = T("fillNone");
      status("");
      return;
    }
    summary.textContent = T("fillCount", { n: info.fields.length });
    form.replaceChildren(...info.fields.map(inputFor));
    form.hidden = false;
    $("#fillFlattenField").hidden = false;
    $("#fillRun").disabled = false;
    status(info.signed ? T("pdfSignedWarn") : "");
  } catch (error) {
    console.error("Fill PDF could not open the file:", error);
    status(pdfError(error));
  }
});

$("#fillRun").addEventListener("click", async () => {
  if (!state.bytes) return;
  const file = state.file;
  const values = {};
  state.fields.forEach((field, index) => {
    const input = $(`#fillField${index}`);
    values[field.name] = field.type === "checkbox" ? input.checked : input.value;
  });
  $("#fillRun").disabled = true;
  resetResult();
  status(T("pdfBusy"));
  try {
    const result = await pdfJob("fill", state.bytes, { values, flatten: $("#fillFlatten").checked });
    if (state.file !== file) return;
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    const link = $("#fillDownload");
    link.href = setUrl("fill", blob);
    link.download = `${baseName(file.name)}-filled.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    status(result.readerDraws ? T("fillReaderDraws") : T(result.flattened ? "fillDoneLocked" : "fillDone", { size: kb(blob.size) }));
  } catch (error) {
    console.error("Fill PDF failed:", error);
    status(pdfError(error));
  } finally {
    $("#fillRun").disabled = false;
  }
});
offerSave($("#fillDownload"), "fill");
})();
