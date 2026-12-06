// Word to text: the text of a .docx with word and character counts. Runs in this browser.
(() => {
const { T, $, kb, setUrl, dropTarget, offerSave } = window.SetBGetToolKit;
const { officeJob, officeError, stem } = window.SetBGetOffice;

const status = (text) => { $("#wordStatus").textContent = text; };
let current = null;

dropTarget($("#wordFile").closest("label"), $("#wordFile"), async ([file]) => {
  current = file;
  $("#wordDownload").hidden = true;
  $("#wordCopy").disabled = true;
  if (/\.doc$/i.test(file.name)) { status(T("officeOldDoc")); return; }
  status(T("officeOpening"));
  try {
    const result = await officeJob("docx", new Uint8Array(await file.arrayBuffer()));
    if (current !== file) return;
    $("#wordEmpty").hidden = true;
    const info = $("#wordInfo");
    info.textContent = `${file.name} · ${kb(file.size)} KB · ${T("tapToChange")}`;
    info.hidden = false;
    $("#wordSummary").hidden = true;
    $("#wordCounts").hidden = false;
    $("#wordWords").textContent = result.words.toLocaleString("en-IN");
    $("#wordChars").textContent = result.characters.toLocaleString("en-IN");
    $("#wordParas").textContent = result.paragraphs.toLocaleString("en-IN");
    $("#wordText").value = result.text;
    $("#wordTextField").hidden = false;
    $("#wordCopy").disabled = !result.text;
    const link = $("#wordDownload");
    link.href = setUrl("word", new Blob([`﻿${result.text}`], { type: "text/plain;charset=utf-8" }));
    link.download = `${stem(file.name)}.txt`;
    link.hidden = !result.text;
    status(result.text ? "" : T("wordEmptyFile"));
  } catch (error) {
    console.error("Word to text failed:", error);
    status(officeError(error));
  }
});
$("#wordCopy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#wordText").value);
  } catch {
    // Clipboard access can be refused; select the text so it can be copied by hand.
    $("#wordText").select();
    document.execCommand?.("copy");
  }
  status(T("wordCopied"));
});
offerSave($("#wordDownload"), "word");
})();
