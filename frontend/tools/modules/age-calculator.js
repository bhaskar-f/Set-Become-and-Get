// Age on the cut-off date.
(() => {
const { T, $, $$, kb, toBlob, debounce, setUrl, loadImage, loadPdfLibrary, loadPdfJs, clearPreview, showImagePreview, showPdfPreview, dropTarget, offerSave, param, textParam, dateParam } = window.SetBGetToolKit;

function ageOn(birth, cutoff) {
  let years = cutoff.getFullYear() - birth.getFullYear();
  let months = cutoff.getMonth() - birth.getMonth();
  let days = cutoff.getDate() - birth.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(cutoff.getFullYear(), cutoff.getMonth(), 0).getDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  return { years, months, days };
}
$("#ageForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const birth = new Date(`${$("#ageDob").value}T00:00:00`);
  const cutoff = new Date(`${$("#ageCutoff").value}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(cutoff.getTime())) return;
  const stamp = $("#ageStamp");
  $("#ageEmpty").hidden = true;
  $("#ageOutput").hidden = false;
  if (birth > cutoff) {
    $("#ageYears").textContent = "0";
    $("#ageDetail").textContent = T("ageAfter");
    stamp.hidden = true;
    return;
  }
  const age = ageOn(birth, cutoff);
  const localeTag = { en: "en-GB", hi: "hi-IN", bn: "bn-IN" }[window.SetBGetPageI18n?.locale] || "en-GB";
  const dateText = cutoff.toLocaleDateString(localeTag, { day: "numeric", month: "long", year: "numeric" });
  $("#ageYears").textContent = age.years;
  $("#ageDetail").textContent = T("ageDetail", { y: age.years, m: age.months, d: age.days, date: dateText });
  const min = $("#ageMin").value === "" ? null : Number($("#ageMin").value);
  const max = $("#ageMax").value === "" ? null : Number($("#ageMax").value);
  if (min === null && max === null) { stamp.hidden = true; return; }
  const tooYoung = min !== null && age.years < min;
  const tooOld = max !== null && age.years > max;
  stamp.textContent = tooYoung || tooOld ? T("outside") : T("within");
  stamp.classList.toggle("is-ink", !(tooYoung || tooOld));
  stamp.hidden = false;
  stamp.style.animation = "none";
  void stamp.offsetWidth;
  stamp.style.animation = "";
});
// ?cutoff=2027-01-01&min=18&max=27 from a job page fills in the notice's rules.
{
  const cutoff = dateParam("cutoff");
  if (cutoff) $("#ageCutoff").value = cutoff;
  const min = param("min", { min: 0, max: 80 });
  const max = param("max", { min: 0, max: 80 });
  if (min !== null) $("#ageMin").value = Math.round(min);
  if (max !== null) $("#ageMax").value = Math.round(max);
}
document.addEventListener("setbget:localechange", () => { if (!$("#ageOutput").hidden) $("#ageForm").requestSubmit(); });
})();
