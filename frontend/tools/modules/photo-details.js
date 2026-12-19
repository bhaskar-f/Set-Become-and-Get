// See and remove the hidden details of a photo, in this browser.
(() => {
const { T, $, make, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { uprightPicture } = window.SetBGetImages;
const { read, strip } = window.SetBGetExif;

const state = { file: null, bytes: null, info: null };
const status = (text) => { $("#pdStatus").textContent = text; };
const say = (text) => { const summary = $("#pdSummary"); summary.dataset.t = ""; summary.textContent = text; };
function show(info) {
  const rows = [];
  if (info.make || info.model) rows.push([T("pdCamera"), `${info.make} ${info.model}`.trim()]);
  if (info.taken) rows.push([T("pdTaken"), info.taken.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3")]);
  if (info.gps) rows.push([T("pdPlace"), `${info.gps.lat}, ${info.gps.lon}`]);
  if (info.software) rows.push([T("pdSoftware"), info.software]);
  if (info.xmp) rows.push([T("pdOther"), T("pdXmp")]);
  if (info.comment) rows.push([T("pdOther"), T("pdComment")]);
  if (info.textChunks) rows.push([T("pdOther"), T("pdTextChunks", { n: info.textChunks })]);
  const list = $("#pdList");
  list.replaceChildren(...rows.map(([name, value]) => { const row = make("div"); row.append(make("dt", { textContent: name }), make("dd", { textContent: value })); return row; }));
  list.hidden = !rows.length;
}
dropTarget($("#pdFile").closest("label"), $("#pdFile"), async ([file]) => {
  $("#pdDownload").hidden = true;
  status("");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = read(bytes);
    if (info.kind === "other") { say(T("pdWrongType")); $("#pdRun").disabled = true; $("#pdList").hidden = true; return; }
    Object.assign(state, { file, bytes, info });
    $("#pdEmpty").hidden = true;
    const label = $("#pdInfo");
    label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    show(info);
    say(info.hasDetails ? (info.gps ? T("pdFoundPlace") : T("pdFound")) : T("pdNone"));
    $("#pdRun").disabled = !info.hasDetails;
  } catch (error) {
    console.error("Photo details could not be read:", error);
    say(T("pdWrongType"));
  }
});
$("#pdRun").addEventListener("click", async () => {
  if (!state.bytes) return;
  $("#pdRun").disabled = true;
  try {
    const png = state.info.kind === "png";
    // A phone photo that is stored turned (orientation 3, 6 or 8) is turned upright first, so removing the tag cannot rotate it.
    const turned = state.info.kind === "jpeg" && state.info.orientation && state.info.orientation !== 1;
    const base = turned ? (await uprightPicture(state.file)).bytes : state.bytes;
    const clean = strip(base);
    const link = $("#pdDownload");
    link.href = setUrl("details", new Blob([clean], { type: png ? "image/png" : "image/jpeg" }));
    link.download = `${state.file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60) || "photo"}-clean.${png ? "png" : "jpg"}`;
    link.hidden = false;
    status(T("pdDone", { before: kb(state.bytes.length), after: kb(clean.length) }));
  } catch (error) {
    console.error("Details could not be removed:", error);
    status(T("pdFailed"));
  } finally { $("#pdRun").disabled = false; }
});
offerSave($("#pdDownload"), "details", () => "photo");
})();
