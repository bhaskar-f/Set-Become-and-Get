// Take a password off a PDF, or put one on. Runs in this browser (the PDF worker does the work); nothing is uploaded.
(() => {
const { T, $, $$, kb, setUrl, clearPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { pdfJob, baseName } = window.SetBGetPages;

const state = { file: null, bytes: null, info: null, mode: /protect-pdf/.test(location.pathname) ? "protect" : "unlock", busy: false };
const status = (text) => { $("#lkStatus").textContent = text; };
const say = (text) => { const summary = $("#lkSummary"); summary.dataset.t = ""; summary.textContent = text; };

function resetResult() { const link = $("#lkDownload"); link.hidden = true; clearPreview(link); }
function setMode(mode) {
  state.mode = mode;
  $$("[data-lk-mode]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.lkMode === mode)));
  $$(".edit-group").forEach((group) => { group.hidden = group.dataset.group !== mode; });
  resetResult();
  describe();
}
function describe() {
  const info = state.info;
  $("#lkOpenField").hidden = !(info && info.protected && info.needsPassword);
  if (!info) return;
  if (state.mode === "unlock") say(!info.protected ? T("lkNotLocked") : info.needsPassword ? T("lkNeedsPassword") : T("lkOnlyRestricted"));
  else say(info.protected ? T("lkAlready") : T("lkReadyProtect"));
  $("#lkUnlockRun").disabled = !info.protected;
  $("#lkProtectRun").disabled = info.protected || !$("#lkNewPassword").value;
}
$$("[data-lk-mode]").forEach((chip) => chip.addEventListener("click", () => setMode(chip.dataset.lkMode)));
$("#lkNewPassword").addEventListener("input", describe);
$("#lkShow").addEventListener("change", () => { $("#lkNewPassword").type = $("#lkShow").checked ? "text" : "password"; });

dropTarget($("#lkFile").closest("label"), $("#lkFile"), async ([file]) => {
  Object.assign(state, { file, bytes: null, info: null });
  resetResult();
  status("");
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { say(T("pdfErrNotPdf")); return; }
  say(T("pdfOpening"));
  try {
    state.bytes = new Uint8Array(await file.arrayBuffer());
    state.info = await pdfJob("lockInfo", state.bytes);
    $("#lkEmpty").hidden = true;
    const label = $("#lkInfo");
    label.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    label.hidden = false;
    describe();
  } catch (error) {
    console.error("Unlock PDF could not read the file:", error);
    say(T(error.code === "unsupported" ? "lkUnsupported" : "pdfErrUnreadable"));
  }
});

function show(bytes, suffix, message) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const link = $("#lkDownload");
  link.href = setUrl("lock", blob);
  link.download = `${baseName(state.file.name)}-${suffix}.pdf`;
  link.hidden = false;
  link.scrollIntoView({ behavior: "smooth", block: "center" });
  status(T(message, { size: kb(blob.size) }));
}
const failure = (error) => T(error.code === "password" ? "lkWrongPassword" : error.code === "objstm" ? "lkPacked" : error.code === "unsupported" ? "lkUnsupported" : error.code === "alreadyProtected" ? "lkAlready" : "pdfErrUnreadable");
async function run(button, work) {
  if (state.busy || !state.bytes) return;
  state.busy = true;
  button.disabled = true;
  resetResult();
  status(T("pdfBusy"));
  try { await work(); } catch (error) {
    console.error("Unlock PDF failed:", error);
    status(failure(error));
  } finally { state.busy = false; describe(); }
}
$("#lkUnlockRun").addEventListener("click", () => run($("#lkUnlockRun"), async () => {
  const result = await pdfJob("unlockPdf", state.bytes, { password: $("#lkOpenPassword").value });
  show(result.bytes, "unlocked", "lkUnlockedDone");
}));
$("#lkProtectRun").addEventListener("click", () => run($("#lkProtectRun"), async () => {
  const result = await pdfJob("protectPdf", state.bytes, { userPassword: $("#lkNewPassword").value, allow: { copy: !$("#lkNoCopy").checked, print: !$("#lkNoPrint").checked, edit: false } });
  show(result.bytes, "protected", "lkProtectedDone");
}));

offerSave($("#lkDownload"), "lock");
setMode(state.mode);
document.addEventListener("setbget:localechange", () => describe());
})();
