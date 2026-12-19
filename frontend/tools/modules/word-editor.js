// Change the words of a Word (.docx) file and save it again. Runs in this browser; nothing is uploaded.
(() => {
const { T, $, kb, setUrl, clearPreview, dropTarget, offerSave, make, debounce } = window.SetBGetToolKit;
const { officeJob, officeError, stem } = window.SetBGetOffice;

const PAGE = 60;
const state = { file: null, bytes: null, paragraphs: [], edits: new Map(), limit: PAGE };
const status = (text) => { $("#weStatus").textContent = text; };
const say = (text) => { const summary = $("#weSummary"); summary.dataset.t = ""; summary.textContent = text; };

function visible() {
  const words = $("#weSearchBox").value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return state.paragraphs.filter((item) => !words.length || words.every((word) => (state.edits.get(item.index) ?? item.text).toLocaleLowerCase().includes(word)));
}
function draw() {
  const list = visible();
  const shown = list.slice(0, state.limit);
  $("#weList").replaceChildren(...shown.map((item) => {
    const area = make("textarea", { className: "we-text", value: state.edits.get(item.index) ?? item.text });
    area.rows = Math.min(8, Math.max(1, Math.ceil(area.value.length / 70) + (area.value.split("\n").length - 1)));
    area.setAttribute("aria-label", T("weParaAria", { text: item.text.slice(0, 60) }));
    const card = make("div", { className: `we-card${state.edits.has(item.index) ? " is-edited" : ""}` }, [area]);
    area.addEventListener("input", () => {
      if (area.value === item.text) state.edits.delete(item.index); else state.edits.set(item.index, area.value);
      card.classList.toggle("is-edited", state.edits.has(item.index));
      update();
    });
    return card;
  }));
  $("#weList").hidden = false;
  $("#weMore").hidden = shown.length >= list.length;
  update();
}
function update() {
  const changed = state.edits.size;
  say(T("weCount", { n: state.paragraphs.length.toLocaleString("en-IN") }) + (changed ? ` ${T("xeChanged", { n: changed })}` : ""));
  $("#weSave").disabled = !changed;
  if (changed) resetResult();
}
function resetResult() {
  const link = $("#weDownload");
  link.hidden = true;
  clearPreview(link);
}
$("#weSearchBox").addEventListener("input", debounce(() => { state.limit = PAGE; draw(); }, 150));
$("#weMore").addEventListener("click", () => { state.limit += PAGE; draw(); });

dropTarget($("#weFile").closest("label"), $("#weFile"), async ([file]) => {
  state.file = file;
  resetResult();
  if (/\.doc$/i.test(file.name)) { status(T("officeOldDoc")); return; }
  status(T("officeOpening"));
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { paragraphs } = await officeJob("docxParagraphs", bytes);
    if (state.file !== file) return;
    Object.assign(state, { bytes, paragraphs, edits: new Map(), limit: PAGE });
    $("#weEmpty").hidden = true;
    const info = $("#weInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#weSearchBox").disabled = false;
    status(paragraphs.length ? "" : T("wordEmptyFile"));
    draw();
  } catch (error) {
    console.error("Word editor could not open the file:", error);
    $("#weList").hidden = true;
    status(officeError(error));
  }
});

$("#weSave").addEventListener("click", async () => {
  if (!state.edits.size) return;
  const file = state.file;
  $("#weSave").disabled = true;
  status(T("pdfBusy"));
  try {
    const edits = [...state.edits.entries()].map(([index, text]) => ({ index, text }));
    const { bytes } = await officeJob("editDocx", state.bytes, { edits });
    if (state.file !== file) return;
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    const link = $("#weDownload");
    link.href = setUrl("wordedit", blob);
    link.download = `${stem(file.name)}-edited.docx`;
    link.hidden = false;
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(T("weSaved", { n: edits.length, size: kb(blob.size) }));
  } catch (error) {
    console.error("Word editor could not save:", error);
    status(officeError(error));
  } finally { $("#weSave").disabled = !state.edits.size; }
});

offerSave($("#weDownload"), "wordedit");
document.addEventListener("setbget:localechange", () => { if (state.paragraphs.length) draw(); });
})();
