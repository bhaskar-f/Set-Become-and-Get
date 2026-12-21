// Check the digital signatures in a PDF, as Adobe Reader does, on this device. India's root certificates are built in.
(() => {
const { T, $, kb, setUrl, clearPreview, dropTarget, offerSave } = window.SetBGetToolKit;
const { baseName } = window.SetBGetPages;
const view = window.SetBGetSigView;

const state = { file: null, bytes: null, token: 0 };
const status = (key, values) => { const line = $("#sigStatus"); line.dataset.t = ""; line.textContent = key ? T(key, values) : ""; line.hidden = !key; };
function reset() { $("#sigList").replaceChildren(); const link = $("#sigDownload"); link.hidden = true; clearPreview(link); }
function signedVersion(result) {
  const link = $("#sigDownload");
  link.href = setUrl("signed", new Blob([state.bytes.subarray(0, result.signedEnd)], { type: "application/pdf" }));
  link.download = `${baseName(state.file.name)}-as-signed.pdf`;
  link.hidden = false;
  link.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
dropTarget($("#sigFile").closest("label"), $("#sigFile"), async ([file]) => {
  const token = ++state.token;
  reset();
  status("sigChecking");
  try {
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { status("pdfErrNotPdf"); return; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const results = await view.check(bytes);
    if (token !== state.token) return;
    Object.assign(state, { file, bytes });
    $("#sigEmpty").hidden = true;
    const info = $("#sigInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T(results.length === 1 ? "sigCountOne" : "sigCount", { n: results.length })} · ${T("tapToChange")}`;
    info.hidden = false;
    if (!results.length) { status("sigNone"); return; }
    status("");
    // The latest signature first: it covers the most of the file.
    $("#sigList").replaceChildren(...[...results].reverse().map((result) => view.details(result, { onSigned: signedVersion })));
  } catch (error) {
    console.error("Signatures could not be checked:", error);
    status("pdfErrUnreadable");
  }
});
offerSave($("#sigDownload"), "signed");
})();
