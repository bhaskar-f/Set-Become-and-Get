// Make a bio-data or resume as a PDF with real text. Runs in this browser (the PDF worker writes the file).
(() => {
const { T, $, make, kb, setUrl, clearPreview, showPdfPreview, offerSave } = window.SetBGetToolKit;
const { pdfJob, pdfError, pictureBytes } = window.SetBGetPages;

const KEY = "setbget_resume";
const FIELDS = ["Kind", "Post", "Name", "Father", "Dob", "Gender", "Category", "Nationality", "Phone", "Email", "Address", "Objective", "Skills", "Declaration", "Place", "Date"];
const status = (text) => { $("#rbStatus").textContent = text; };

// A small table of text boxes with a "remove" button on each row.
function rows(host, columns, initial, minimum = 1) {
  const list = [];
  const add = (values = []) => {
    const inputs = columns.map((column, index) => { const input = make("input", { type: "text", value: values[index] || "" }); input.setAttribute("aria-label", T(column)); input.placeholder = T(column); input.addEventListener("input", save); return input; });
    const remove = make("button", { type: "button", className: "tool-chip", textContent: "×" });
    remove.setAttribute("aria-label", T("rbRemoveRow"));
    const row = make("div", { className: "rb-row" }, [...inputs, remove]);
    remove.addEventListener("click", () => { if (list.length > minimum) { row.remove(); list.splice(list.indexOf(entry), 1); save(); } else inputs.forEach((input) => { input.value = ""; }); });
    const entry = { inputs };
    list.push(entry);
    host.append(row);
  };
  (initial.length ? initial : [[]]).forEach(add);
  return { add, values: () => list.map((entry) => entry.inputs.map((input) => input.value.trim())).filter((row) => row.some(Boolean)), raw: () => list.map((entry) => entry.inputs.map((input) => input.value)) };
}
const education = rows($("#rbEducation"), ["rbExam", "rbBoard", "rbYear", "rbMarks"], [["10th"], ["12th"], [""]], 1);
const experience = rows($("#rbExperience"), ["rbOrg", "rbRole", "rbPeriod", "rbDetails"], [], 1);
$("#rbAddEducation").addEventListener("click", () => education.add());
$("#rbAddExperience").addEventListener("click", () => experience.add());

/* Remember details on this device only (localStorage), if asked. Pictures are not remembered. */
function save() {
  if (!$("#rbRemember").checked) { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } return; }
  const data = { remember: true, education: education.raw(), experience: experience.raw() };
  for (const field of FIELDS) data[field] = $(`#rb${field}`).value;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
}
function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!data) return;
    for (const field of FIELDS) if (typeof data[field] === "string") $(`#rb${field}`).value = data[field];
    $("#rbRemember").checked = true;
    $("#rbEducation").replaceChildren(); $("#rbExperience").replaceChildren();
    const e = rows($("#rbEducation"), ["rbExam", "rbBoard", "rbYear", "rbMarks"], data.education || [], 1);
    const x = rows($("#rbExperience"), ["rbOrg", "rbRole", "rbPeriod", "rbDetails"], data.experience || [], 1);
    Object.assign(education, e); Object.assign(experience, x);
    $("#rbAddEducation").onclick = () => e.add(); $("#rbAddExperience").onclick = () => x.add();
  } catch { /* nothing saved */ }
}
$("#rbForm").addEventListener("input", save);
$("#rbRemember").addEventListener("change", save);
$("#rbDate").value = new Date().toLocaleDateString("en-GB");
$("#rbDeclaration").value = T("rbDeclarationText");
restore();
// A declaration left as the page's own wording follows the language; a changed one is kept.
document.addEventListener("setbget:localechange", () => { if ($("#rbDeclaration").dataset.own !== "1") $("#rbDeclaration").value = T("rbDeclarationText"); });
$("#rbDeclaration").addEventListener("input", () => { $("#rbDeclaration").dataset.own = "1"; });

function sections() {
  const v = (field) => $(`#rb${field}`).value.trim();
  const personal = { title: T("rbPersonal"), kind: "pairs", pairs: [[T("rbName"), v("Name")], [T("rbFather"), v("Father")], [T("rbDob"), v("Dob")], [T("rbGender"), v("Gender")], [T("rbCategory"), v("Category")], [T("rbNationality"), v("Nationality")], [T("rbAddress"), v("Address")], [T("rbPhone"), v("Phone")], [T("rbEmail"), v("Email")]] };
  const objective = { title: T("rbObjectiveTitle"), kind: "text", text: v("Objective") };
  const edu = { title: T("rbEducation"), kind: "table", columns: [T("rbExam"), T("rbBoard"), T("rbYear"), T("rbMarks")], weights: [2, 3, 1, 1], rows: education.values() };
  const exp = { title: T("rbExperience").replace(/\s*\(.*\)$/, ""), kind: "table", columns: [T("rbOrg"), T("rbRole"), T("rbPeriod"), T("rbDetails")], weights: [3, 2, 2, 3], rows: experience.values() };
  const skills = { title: T("rbSkillsTitle"), kind: "list", items: v("Skills").split("\n").map((line) => line.trim()) };
  return v("Kind") === "resume" || $("#rbKind").value === "resume" ? [objective, exp, edu, skills, personal] : [personal, objective, edu, exp, skills];
}

$("#rbForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!$("#rbName").value.trim()) { status(T("rbNeedName")); $("#rbName").focus(); return; }
  const button = $("#rbMake");
  button.disabled = true;
  const link = $("#rbDownload");
  link.hidden = true;
  clearPreview(link);
  status(T("pdfBusy"));
  try {
    const picture = async (id) => { const [file] = $(id).files; return file ? (await pictureBytes(file)).bytes : null; };
    const result = await pdfJob("makeResume", null, {
      template: $("#rbKind").value, name: $("#rbName").value.trim(), subtitle: $("#rbPost").value.trim() ? `${T("rbPostFor").replace(/\s*\(.*\)$/, "")}: ${$("#rbPost").value.trim()}` : "",
      photo: await picture("#rbPhoto"), signature: await picture("#rbSignature"), sections: sections(),
      declaration: $("#rbDeclaration").value, place: $("#rbPlace").value.trim(), date: $("#rbDate").value.trim(), labels: { place: T("rbPlace"), date: T("rbDate"), signature: T("rbSignatureCaption") },
    });
    const blob = new Blob([result.bytes], { type: "application/pdf" });
    link.href = setUrl("resume", blob);
    link.download = `${$("#rbName").value.trim().replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60) || "bio-data"}.pdf`;
    link.hidden = false;
    showPdfPreview(link, blob);
    link.scrollIntoView({ behavior: "smooth", block: "center" });
    status(T("rbDone", { pages: result.pages, size: kb(blob.size) }));
  } catch (error) {
    console.error("Resume builder failed:", error);
    status(error.code === "load" || error.code === "fonts" ? T("rbFonts") : pdfError(error));
  } finally { button.disabled = false; }
});
offerSave($("#rbDownload"), "resume");
})();
