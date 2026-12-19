// Marks, percentage and CGPA conversions, in this browser.
(() => {
const { T, $ } = window.SetBGetToolKit;
const m = window.SetBGetMarks;
const number = (id) => { const box = $(id); return box.value.trim() === "" ? NaN : Number(box.value); };
function update() {
  const percent = m.marksToPercent(number("#mcObtained"), number("#mcTotal"));
  const marks = $("#mcMarksOut");
  marks.textContent = percent === null ? (Number.isNaN(number("#mcObtained")) || Number.isNaN(number("#mcTotal")) ? "" : T("mcInvalid")) : `${percent}% · ${T(`mcDiv_${m.division(percent)}`)}`;
  const multiplier = Number.isNaN(number("#mcMultiplier")) ? 9.5 : number("#mcMultiplier");
  const fromCgpa = m.cgpaToPercent(number("#mcCgpa"), multiplier);
  $("#mcCgpaOut").textContent = fromCgpa === null ? (Number.isNaN(number("#mcCgpa")) ? "" : T("mcInvalid")) : `${fromCgpa}%`;
  const toCgpa = m.percentToCgpa(number("#mcPercent"), multiplier);
  $("#mcPercentOut").textContent = toCgpa === null ? (Number.isNaN(number("#mcPercent")) ? "" : T("mcInvalid")) : `${T("mcCgpaIs")} ${toCgpa}`;
}
["#mcObtained", "#mcTotal", "#mcCgpa", "#mcMultiplier", "#mcPercent"].forEach((id) => $(id).addEventListener("input", update));
document.addEventListener("setbget:localechange", update);
update();
})();
