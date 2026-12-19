// Count words, letters and sentences, in this browser.
(() => {
const { T, $ } = window.SetBGetToolKit;
const { stats } = window.SetBGetTextStats;
const minutes = (value) => (value < 1 / 60 ? T("wcLess") : value < 1 ? T("wcSeconds", { n: Math.max(1, Math.round(value * 60)) }) : T("wcMinutes", { n: Math.round(value * 10) / 10 }));
function update() {
  const s = stats($("#wcBox").value);
  const n = (value) => value.toLocaleString("en-IN");
  $("#wcWordsN").textContent = n(s.words);
  $("#wcCharsN").textContent = n(s.chars);
  $("#wcCharsNoN").textContent = n(s.charsNoSpaces);
  $("#wcSentencesN").textContent = n(s.sentences);
  $("#wcParagraphsN").textContent = n(s.paragraphs);
  $("#wcReadN").textContent = s.words ? minutes(s.readingMinutes) : "0";
  $("#wcTypeN").textContent = s.words ? minutes(s.typingMinutes) : "0";
}
$("#wcBox").addEventListener("input", update);
document.addEventListener("setbget:localechange", update);
update();
})();
