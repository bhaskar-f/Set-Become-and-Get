// Compare two pasted texts word by word, in this browser.
(() => {
const { T, $, make } = window.SetBGetToolKit;
const { diffWords, counts } = window.SetBGetTextDiff;
function run() {
  const ops = diffWords($("#tcA").value, $("#tcB").value);
  const c = counts(ops);
  const out = $("#tcOut");
  out.replaceChildren();
  ops.forEach((op, index) => {
    const part = make(op.type === "ins" ? "ins" : op.type === "del" ? "del" : "span");
    part.textContent = op.text;
    out.append(part, index < ops.length - 1 ? " " : "");
  });
  out.hidden = !ops.length;
  $("#tcSummary").textContent = !ops.length ? "" : c.added || c.removed ? T("tcResult", { added: c.added, removed: c.removed }) : T("cmpSame");
}
$("#tcRun").addEventListener("click", run);
})();
