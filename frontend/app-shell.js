/* The app design (Android and iPhone app only; app-boot.js loads this file). One top bar, one bottom menu, the first
   question, and the screens More and Practice. Pages of the website show inside this frame with their own contents. */
(() => {
const App = window.SetBGetApp;
if (!App) return;

/* ---------- Words ---------- */
const WORDS = {
  en: {
    choose: "Choose",
    tryAgain: "Try again",
    closing: "Closing soon", newCard: "New jobs", newSince: "{n} posted since yesterday", nothingNew: "Nothing new since yesterday", quick: "Quick start", formPhoto: "Form photo", mockShort: "Mock test", daysLeft: "{n} days left", oneDayLeft: "1 day left", lastDay: "Last day", unread: "Unread", markAll: "Mark all read", groupToday: "Today", groupEarlier: "Earlier", noAlerts: "No alerts yet.", needSignIn: "Sign in to see this.", signIn: "Sign in", signOut: "Sign out", counts: "Your jobs", newAlerts: "New alerts", aboutYou: "About you", account: "Account", education: "Education", prefs: "Job preferences", alertSettings: "Alert settings", loadFail: "Could not load. Check your connection.", noJobs: "No open jobs right now.",
    newJobs: "New", closingSoon: "Closing soon", savedChip: "Saved", postedToday: "posted today", postedYesterday: "posted yesterday", postedAgo: "posted {n} days ago", filters: "Filters", saveJob: "Save job", unsaveJob: "Remove from saved", shareJob: "Share job", applyOfficial: "Apply on official site", trackJob: "Track my application", fold: "Show or hide",
    save: "Save to phone", share: "Share", savedIn: "Saved in Downloads: {name}", saveFailed: "The file could not be saved. Please try again.", updateApp: "To save files, please update the app.", update: "Update",
    today: "Today", jobs: "Jobs", tools: "Tools", practice: "Practice", more: "More", allTools: "All tools", myDocs: "My documents",
    back: "Back", alerts: "Alerts", profile: "Profile", search: "Search", menu: "App menu",
    job: "Job details", boards: "Boards", daily: "Daily learning", dailySub: "Current affairs and words", mock: "Mock tests", mockSub: "Timed, like the real exam",
    report: "My mock report", typing: "Typing", typingSub: "Lessons, tests and races", prep: "Exam preparation", prepSub: "Syllabus and old papers", rush: "Number Rush", rushSub: "A quick maths game",
    communities: "Communities", communitiesSub: "Talk with other students", eligibility: "Eligibility checker", eligibilitySub: "See which jobs fit you",
    tracker: "Job tracker", trackerSub: "Saved and applied jobs", offline: "Use offline", offlineSub: "Keep the tools on your phone", language: "Language",
    onlyTools: "Only file tools", onlyToolsSub: "Hide jobs and exams", exams: "Exams and jobs", examsSub: "Switch to the student app",
    help: "Help and questions", helpSub: "Answers to common questions", about: "About", contact: "Contact", privacy: "Privacy", terms: "Terms", saved: "Saved jobs", applications: "Applications", settings: "Settings", details: "Personal details", app: "Get the app",
    ask: "What do you want to do?", askStudent: "Prepare for exams and jobs", askStudentSub: "Jobs, practice and file tools", askTools: "Work with files", askToolsSub: "Photos, PDF, Word and Excel", askNote: "You can change this any time in More.",
    all: "All", photos: "Photos", pdf: "PDF", office: "Word and Excel", other: "Other", openFile: "Open a file",
  },
  hi: {
    choose: "चुनें",
    tryAgain: "फिर कोशिश करें",
    closing: "जल्द बंद", newCard: "नई नौकरियाँ", newSince: "कल से {n} नई", nothingNew: "कल से कुछ नया नहीं", quick: "जल्दी शुरू करें", formPhoto: "फ़ॉर्म की फ़ोटो", mockShort: "मॉक टेस्ट", daysLeft: "{n} दिन बाकी", oneDayLeft: "1 दिन बाकी", lastDay: "आख़िरी दिन", unread: "अनपढ़ी", markAll: "सब पढ़ी हुई करें", groupToday: "आज", groupEarlier: "पहले", noAlerts: "अभी कोई सूचना नहीं।", needSignIn: "देखने के लिए साइन इन करें।", signIn: "साइन इन", signOut: "साइन आउट", counts: "आपकी नौकरियाँ", newAlerts: "नई सूचनाएँ", aboutYou: "आपके बारे में", account: "खाता", education: "शिक्षा", prefs: "नौकरी की पसंद", alertSettings: "सूचना सेटिंग", loadFail: "लोड नहीं हुआ। कनेक्शन जाँचें।", noJobs: "अभी कोई खुली नौकरी नहीं।",
    newJobs: "नई", closingSoon: "जल्द बंद", savedChip: "सहेजी", postedToday: "आज डाली गई", postedYesterday: "कल डाली गई", postedAgo: "{n} दिन पहले डाली गई", filters: "फ़िल्टर", saveJob: "नौकरी सहेजें", unsaveJob: "सहेजी से हटाएँ", shareJob: "नौकरी शेयर करें", applyOfficial: "आधिकारिक साइट पर आवेदन करें", trackJob: "मेरा आवेदन ट्रैक करें", fold: "दिखाएँ या छिपाएँ",
    save: "फ़ोन में सेव करें", share: "शेयर", savedIn: "Downloads में सेव हुआ: {name}", saveFailed: "फ़ाइल सेव नहीं हुई। फिर से कोशिश करें।", updateApp: "फ़ाइल सेव करने के लिए ऐप अपडेट करें।", update: "अपडेट करें",
    today: "आज", jobs: "नौकरियाँ", tools: "टूल्स", practice: "अभ्यास", more: "और", allTools: "सभी टूल", myDocs: "मेरे दस्तावेज़",
    back: "वापस", alerts: "सूचनाएँ", profile: "प्रोफ़ाइल", search: "खोजें", menu: "ऐप मेन्यू",
    job: "नौकरी की जानकारी", boards: "बोर्ड", daily: "रोज़ की पढ़ाई", dailySub: "करेंट अफेयर्स और शब्द", mock: "मॉक टेस्ट", mockSub: "समय के साथ, असली परीक्षा जैसा",
    report: "मेरी मॉक रिपोर्ट", typing: "टाइपिंग", typingSub: "पाठ, टेस्ट और रेस", prep: "परीक्षा की तैयारी", prepSub: "सिलेबस और पुराने पेपर", rush: "Number Rush", rushSub: "गणित का छोटा खेल",
    communities: "कम्युनिटी", communitiesSub: "दूसरे छात्रों से बात करें", eligibility: "पात्रता जाँच", eligibilitySub: "देखें कौन-सी नौकरी आपके लिए है",
    tracker: "आवेदन ट्रैकर", trackerSub: "सहेजी और आवेदन की गई नौकरियाँ", offline: "बिना इंटरनेट", offlineSub: "टूल अपने फ़ोन में रखें", language: "भाषा",
    onlyTools: "सिर्फ़ फ़ाइल टूल", onlyToolsSub: "नौकरियाँ और परीक्षा छिपाएँ", exams: "परीक्षा और नौकरियाँ", examsSub: "छात्र वाले ऐप पर जाएँ",
    help: "मदद और सवाल", helpSub: "आम सवालों के जवाब", about: "हमारे बारे में", contact: "संपर्क", privacy: "गोपनीयता", terms: "शर्तें", saved: "सहेजी नौकरियाँ", applications: "आवेदन", settings: "सेटिंग", details: "निजी जानकारी", app: "ऐप पाएँ",
    ask: "आप क्या करना चाहते हैं?", askStudent: "परीक्षा और नौकरी की तैयारी", askStudentSub: "नौकरियाँ, अभ्यास और फ़ाइल टूल", askTools: "फ़ाइलों पर काम", askToolsSub: "फ़ोटो, PDF, Word और Excel", askNote: "इसे कभी भी “और” में बदल सकते हैं।",
    all: "सभी", photos: "फ़ोटो", pdf: "PDF", office: "Word और Excel", other: "अन्य", openFile: "फ़ाइल खोलें",
  },
  bn: {
    choose: "বেছে নিন",
    tryAgain: "আবার চেষ্টা করুন",
    closing: "শীঘ্রই শেষ", newCard: "নতুন চাকরি", newSince: "গতকাল থেকে {n}টি নতুন", nothingNew: "গতকাল থেকে নতুন কিছু নেই", quick: "দ্রুত শুরু", formPhoto: "ফর্মের ছবি", mockShort: "মক টেস্ট", daysLeft: "{n} দিন বাকি", oneDayLeft: "1 দিন বাকি", lastDay: "শেষ দিন", unread: "না-পড়া", markAll: "সব পড়া হয়েছে", groupToday: "আজ", groupEarlier: "আগে", noAlerts: "এখনও কোনো বিজ্ঞপ্তি নেই।", needSignIn: "দেখতে সাইন ইন করুন।", signIn: "সাইন ইন", signOut: "সাইন আউট", counts: "আপনার চাকরি", newAlerts: "নতুন বিজ্ঞপ্তি", aboutYou: "আপনার সম্পর্কে", account: "অ্যাকাউন্ট", education: "শিক্ষা", prefs: "চাকরির পছন্দ", alertSettings: "বিজ্ঞপ্তি সেটিংস", loadFail: "লোড হয়নি। সংযোগ দেখুন।", noJobs: "এখন কোনো খোলা চাকরি নেই।",
    newJobs: "নতুন", closingSoon: "শীঘ্রই শেষ", savedChip: "সেভ করা", postedToday: "আজ দেওয়া হয়েছে", postedYesterday: "গতকাল দেওয়া হয়েছে", postedAgo: "{n} দিন আগে দেওয়া হয়েছে", filters: "ফিল্টার", saveJob: "চাকরি সেভ করুন", unsaveJob: "সেভ থেকে সরান", shareJob: "চাকরি শেয়ার করুন", applyOfficial: "অফিসিয়াল সাইটে আবেদন করুন", trackJob: "আমার আবেদন ট্র্যাক করুন", fold: "দেখান বা লুকান",
    save: "ফোনে সেভ করুন", share: "শেয়ার", savedIn: "Downloads-এ সেভ হয়েছে: {name}", saveFailed: "ফাইল সেভ হয়নি। আবার চেষ্টা করুন।", updateApp: "ফাইল সেভ করতে অ্যাপ আপডেট করুন।", update: "আপডেট করুন",
    today: "আজ", jobs: "চাকরি", tools: "টুলস", practice: "অনুশীলন", more: "আরও", allTools: "সব টুল", myDocs: "আমার নথি",
    back: "ফিরে যান", alerts: "বিজ্ঞপ্তি", profile: "প্রোফাইল", search: "খুঁজুন", menu: "অ্যাপ মেনু",
    job: "চাকরির বিবরণ", boards: "বোর্ড", daily: "রোজকার পড়া", dailySub: "কারেন্ট অ্যাফেয়ার্স ও শব্দ", mock: "মক টেস্ট", mockSub: "সময় ধরে, আসল পরীক্ষার মতো",
    report: "আমার মক রিপোর্ট", typing: "টাইপিং", typingSub: "পাঠ, টেস্ট ও রেস", prep: "পরীক্ষার প্রস্তুতি", prepSub: "সিলেবাস ও পুরোনো প্রশ্ন", rush: "Number Rush", rushSub: "অঙ্কের ছোট খেলা",
    communities: "কমিউনিটি", communitiesSub: "অন্য ছাত্রদের সঙ্গে কথা বলুন", eligibility: "যোগ্যতা যাচাই", eligibilitySub: "কোন চাকরি আপনার জন্য দেখুন",
    tracker: "আবেদন ট্র্যাকার", trackerSub: "সেভ ও আবেদন করা চাকরি", offline: "ইন্টারনেট ছাড়া", offlineSub: "টুলগুলি ফোনে রাখুন", language: "ভাষা",
    onlyTools: "শুধু ফাইল টুল", onlyToolsSub: "চাকরি ও পরীক্ষা লুকান", exams: "পরীক্ষা ও চাকরি", examsSub: "ছাত্রদের অ্যাপে যান",
    help: "সাহায্য ও প্রশ্ন", helpSub: "সাধারণ প্রশ্নের উত্তর", about: "আমাদের কথা", contact: "যোগাযোগ", privacy: "গোপনীয়তা", terms: "শর্তাবলি", saved: "সেভ করা চাকরি", applications: "আবেদন", settings: "সেটিংস", details: "ব্যক্তিগত তথ্য", app: "অ্যাপ নিন",
    ask: "আপনি কী করতে চান?", askStudent: "পরীক্ষা ও চাকরির প্রস্তুতি", askStudentSub: "চাকরি, অনুশীলন ও ফাইল টুল", askTools: "ফাইল নিয়ে কাজ", askToolsSub: "ছবি, PDF, Word ও Excel", askNote: "যেকোনো সময় “আরও”-তে বদলাতে পারবেন।",
    all: "সব", photos: "ছবি", pdf: "PDF", office: "Word ও Excel", other: "অন্যান্য", openFile: "ফাইল খুলুন",
  },
};
const LOCALES = [["en", "English"], ["hi", "हिन्दी"], ["bn", "বাংলা"]];
const locale = () => { try { const kept = localStorage.getItem("setbget_locale"); return WORDS[kept] ? kept : "en"; } catch { return "en"; } };
const w = (key) => WORDS[locale()][key] ?? WORDS.en[key] ?? key;

/* ---------- Icons: 24 × 24 line drawings ---------- */
const ICONS = {
  home: '<path d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6"/>',
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12c6 3 12 3 18 0M12 12.500v1"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6"/>',
  cap: '<path d="M22 9L12 5 2 9l10 4zM22 9v6M6 10.600V16c3 2.700 9 2.700 12 0v-5.400"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  tools: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3M5 4l4 4M4 5l1-1M15 15l4 4M19 20l1-1"/>',
  folder: '<path d="M3 6a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 18a2 2 0 0 0 4 0M12 5V3"/>',
  user: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.500 18.500c1-3.500 10-3.500 11 0"/>',
  back: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  cards: '<path d="M4 8l8-3 5 12-8 3zM15 5h3a1 1 0 0 1 1 1l1 9"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12l3 3 5-6"/>',
  clipboard: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M10 14h4"/>',
  book: '<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v13"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  people: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-7 12-7 12 0M16 4.500a3.500 3.500 0 0 1 0 7M18 14.500c2 .6 3 2.500 3 5.500"/>',
  list: '<path d="M11 6h9M11 12h9M11 18h9M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2"/>',
  language: '<path d="M4 6h9M8.500 4v2c0 4-2 7-5 8M6 9c0 2 3 4 6 5M12 20l4-9 4 9M13.500 17h5"/>',
  filters: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"/>',
  bookmark: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>',
  share: '<circle cx="6" cy="12" r="2.500"/><circle cx="17" cy="6" r="2.500"/><circle cx="17" cy="18" r="2.500"/><path d="M8.300 10.800l6.400-3.600M8.300 13.200l6.400 3.600"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 17h.01"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.file}</svg>`;
const make = (tag, cls = "", text) => { const item = document.createElement(tag); if (cls) item.className = cls; if (text !== undefined) item.textContent = text; return item; };
// Underlined tabs: the app's way to switch between views of one list. aria-selected marks the open one.
function tabs(list, selected, go, cls = "") {
  const box = make("div", `app-tabs ${cls}`.trim());
  box.setAttribute("role", "tablist");
  for (const [key, text] of list) {
    const tab = make("button", "", text);
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(key === selected));
    tab.addEventListener("click", () => go(key));
    box.append(tab);
  }
  return box;
}
// Every icon is drawn in one of five pencils, with the line under it.
function inked(name, ink) { const box = make("span", `app-ink ink-${ink}`); box.innerHTML = svg(name); return box; }
// One row of a list: [icon, title, line under it, pencil, address or action]
function row([icon, title, sub, ink, go]) {
  const item = make(typeof go === "string" ? "a" : "button", "app-row");
  if (typeof go === "string") item.href = go;
  else { item.type = "button"; item.addEventListener("click", go); }
  const text = make("span", "app-row-text");
  text.append(make("strong", "", title));
  if (sub) text.append(make("span", "", sub));
  const arrow = make("span", `app-next ink-${ink}`);
  arrow.innerHTML = svg("next");
  item.append(inked(icon, ink), text, arrow);
  return item;
}

/* ---------- Which page is this? ---------- */
const path = App.path;
const onTools = /^\/tools(\/|$)/.test(path);
const info = /^\/(privacy|terms|about|contact|faqs)$/.test(path);
// The tools menu shows for someone who only wants tools, and until they say otherwise on a tools page.
const toolsMenu = App.mode === "tools" ? onTools || info : onTools && App.mode !== "student";
const hub = path === "/tools";
const openedTool = () => document.body.dataset.tool || "";
const VIEWS = { "#allTools": "all", "#myDocs": "docs", "#offlinePack": "offline", "#more": "more" };
const view = () => (hub ? VIEWS[location.hash] || "home" : "");

const TABS = [["today", "/", "home", "red"], ["jobs", "/jobs", "jobs", "blue"], ["tools", "/tools/", "file", "amber"], ["practice", "/services/practice", "cap", "green"], ["more", "/services", "grid", "purple"]];
const TOOL_TABS = [["tools", "/tools/", "file", "amber"], ["allTools", "/tools/#allTools", "tools", "blue"], ["myDocs", "/tools/#myDocs", "folder", "green"], ["more", "/tools/#more", "grid", "purple"]];

// [address, menu tab, title, pencil, parent page]. No parent: it is a tab of its own, with no Back.
const PAGES = [
  [/^\/(index\.html)?$/, "today", "today", "red"],
  [/^\/jobs$/, "jobs", "jobs", "blue"],
  [/^\/jobs\//, "jobs", "job", "blue", "/jobs"],
  [/^\/boards/, "jobs", "boards", "blue", "/jobs"],
  [/^\/services\/practice$/, "practice", "practice", "green"],
  [/^\/daily-learning/, "practice", "daily", "green", "/services/practice"],
  [/^\/mock-tests\/report/, "practice", "report", "blue", "/mock-tests/"],
  [/^\/mock-tests/, "practice", "mock", "blue", "/services/practice"],
  [/^\/typing/, "practice", "typing", "purple", "/services/practice"],
  [/^\/services\/preparation$/, "practice", "prep", "amber", "/services/practice"],
  [/^\/services$/, "more", "more", "purple"],
  [/^\/communities/, "more", "communities", "blue", "/services"],
  [/^\/services\/eligibility$/, "more", "eligibility", "green", "/services"],
  [/^\/services\/tracker$/, "more", "tracker", "red", "/services"],
  [/^\/dashboard\/applications$/, "more", "applications", "red", "/dashboard"],
  [/^\/dashboard\/saved$/, "more", "saved", "red", "/dashboard"],
  [/^\/(dashboard\/)?notifications$/, "", "alerts", "amber", "/"],
  [/^\/dashboard$/, "", "profile", "purple", "/"],
  [/^\/dashboard/, "more", "profile", "purple", "/dashboard"],
  [/^\/profile$/, "more", "details", "blue", "/dashboard"],
  [/^\/settings$/, "more", "settings", "purple", "/dashboard"],
  [/^\/faqs$/, "more", "help", "blue", "/services"],
  [/^\/about$/, "more", "about", "blue", "/services"],
  [/^\/contact$/, "more", "contact", "blue", "/services"],
  [/^\/privacy$/, "more", "privacy", "blue", "/services"],
  [/^\/terms$/, "more", "terms", "blue", "/services"],
  [/^\/app$/, "more", "app", "blue", "/services"],
];
function place() {
  if (onTools) {
    if (openedTool()) return { tab: "tools", title: document.querySelector(".tool-page > h1")?.textContent || w("tools"), ink: "amber", parent: "/tools/" };
    if (!hub) return { tab: "tools", title: w("openFile"), ink: "amber", parent: "/tools/" };
    const at = view();
    if (at === "all") return { tab: toolsMenu ? "allTools" : "tools", title: w("allTools"), ink: "blue", parent: toolsMenu ? "" : "/tools/" };
    if (at === "docs") return { tab: toolsMenu ? "myDocs" : "tools", title: w("myDocs"), ink: "green", parent: toolsMenu ? "" : "/tools/" };
    if (at === "offline") return { tab: "more", title: w("offline"), ink: "amber", parent: toolsMenu ? "/tools/#more" : "/services" };
    if (at === "more") return { tab: "more", title: w("more"), ink: "purple", parent: "" };
    return { tab: "tools", title: w("tools"), ink: "amber", parent: "" };
  }
  const found = PAGES.find(([rule]) => rule.test(path));
  if (!found) return { tab: "", title: "Set Become Get", ink: "red", parent: "/" };
  const [, tab, title, ink, parent = ""] = found;
  return { tab, title: w(title), ink, parent: parent && toolsMenu ? "/tools/#more" : parent };
}

/* ---------- Top bar ---------- */
const top = make("header", "app-top");
const iconButton = (name, label, ink, go) => {
  const item = make(typeof go === "string" ? "a" : "button", `app-icon ink-${ink}`);
  if (typeof go === "string") item.href = go;
  else { item.type = "button"; item.addEventListener("click", go); }
  item.setAttribute("aria-label", label);
  item.innerHTML = svg(name);
  return item;
};
function goBack(parent) {
  // A job that opened this tool comes first (kit.js keeps its address in the breadcrumb).
  const crumb = document.querySelector(".tool-crumbs a")?.getAttribute("href") || "";
  if (crumb.startsWith("/jobs/")) { location.href = crumb; return; }
  const from = document.referrer && new URL(document.referrer).origin === location.origin;
  if (from && history.length > 1) history.back();
  else location.href = parent;
}
function findTool() {
  location.hash = "#allTools";
  requestAnimationFrame(() => document.querySelector("#toolSearch")?.focus());
}
function drawTop(here) {
  const title = make("h1", `app-title ink-${here.ink}`);
  title.append(make("span", "", here.title));
  const actions = [];
  if (hub && view() === "home") actions.push(iconButton("search", w("search"), "blue", findTool));
  if (path === "/jobs") actions.push(iconButton("search", w("search"), "blue", () => openFilters(true)), iconButton("filters", w("filters"), "green", () => openFilters(false)));
  if (/^\/jobs\/[^/]+$/.test(path)) actions.push(...jobIcons());
  // A viewer's "Edit" sits in the top bar once a file is open.
  const edit = document.querySelector("#editFile");
  if (edit && !edit.closest("[hidden]")) {
    const item = make("button", "app-edit");
    item.type = "button";
    item.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.pen}</svg>`;
    item.append(document.createTextNode(` ${edit.textContent}`));
    item.addEventListener("click", () => edit.click());
    actions.push(item);
  }
  if (!toolsMenu && !here.parent && path !== "/jobs") actions.push(withDot(iconButton("bell", w("alerts"), "amber", "/notifications")), iconButton("user", w("profile"), "purple", "/dashboard"));
  top.classList.toggle("is-sub", Boolean(here.parent));
  top.replaceChildren(...(here.parent ? [iconButton("back", w("back"), "blue", () => goBack(here.parent))] : []), title, ...actions);
}

/* ---------- Jobs ---------- */
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10); // India's date
const inDays = (n) => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
function openFilters(focusSearch) {
  const root = document.documentElement;
  const open = focusSearch ? true : !root.classList.contains("app-filtering");
  root.classList.toggle("app-filtering", open);
  const form = document.querySelector(".public-filter-form");
  if (!form) return;
  const more = form.querySelector(".public-more-filters");
  if (more && !focusSearch) more.open = open;
  if (open) { form.scrollIntoView({ block: "start" }); if (focusSearch) form.querySelector('input[name="q"]')?.focus(); }
}
const kindChips = make("div", "app-tabs app-jobkinds");
kindChips.setAttribute("role", "tablist");
function drawKinds2() {
  const query = new URLSearchParams(location.search);
  const now = query.get("sort") === "newest" ? "new" : query.get("deadlineBefore") ? "closing" : "all";
  const go = (address) => () => location.assign(address);
  const items = [["all", w("all"), "/jobs"], ["new", w("newJobs"), `/jobs?sort=newest&deadlineAfter=${today()}`], ["closing", w("closingSoon"), `/jobs?deadlineAfter=${today()}&deadlineBefore=${inDays(7)}`], ["saved", w("savedChip"), "/dashboard/saved"]];
  kindChips.replaceChildren(...items.map(([key, text, address]) => {
    const tab = make("button", "", text);
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(key === now));
    tab.addEventListener("click", go(address));
    return tab;
  }));
}
// "posted 2 days ago" on the cards of the New list, and the days left in red when it is nearly over.
function markCards() {
  const root = document.querySelector("#publicPageRoot");
  if (!root) return;
  const showPosted = new URLSearchParams(location.search).get("sort") === "newest";
  for (const card of root.querySelectorAll(".public-job-card")) {
    if (Number(card.dataset.left) < 5 && card.dataset.left !== undefined) card.classList.add("is-soon");
    if (Number(card.dataset.left) <= 0 && card.dataset.left !== undefined) card.classList.add("is-last");
    if (!showPosted || !card.dataset.posted || card.querySelector(".app-posted")) continue;
    const days = Math.max(0, Math.round((Date.parse(today()) - Date.parse(String(card.dataset.posted).slice(0, 10))) / 86400000));
    const text = days === 0 ? w("postedToday") : days === 1 ? w("postedYesterday") : w("postedAgo").replace("{n}", days);
    const line = make("p", "app-posted", text);
    const meta = card.querySelector(".public-card-meta");
    if (meta) meta.before(line); else card.append(line);
  }
}
// The job page keeps its own buttons for saving and sharing; the top bar presses them.
const jobButton = (index) => document.querySelectorAll(".job-detail-user-actions > button, .job-detail-share")[index];
function jobIcons() {
  const saved = document.querySelector(".job-detail-user-actions > button:nth-child(2)")?.hidden === false;
  const bookmark = iconButton("bookmark", w(saved ? "unsaveJob" : "saveJob"), "red", () => { const buttons = document.querySelectorAll(".job-detail-user-actions > button"); (saved ? buttons[1] : buttons[0])?.click(); setTimeout(() => place() && draw(), 400); });
  if (saved) bookmark.classList.add("is-filled");
  const share = iconButton("share", w("shareJob"), "green", () => document.querySelector(".job-detail-share")?.click());
  return document.querySelector(".job-detail-user-actions") ? [bookmark, share] : [];
}
// Sections fold; the official apply button stays at the bottom.
function shapeJob() {
  const root = document.querySelector("#jobDetailRoot");
  if (!root) return;
  const sections = [...root.querySelectorAll(".job-detail-sections > section, .job-detail-sections > div")];
  sections.forEach((item) => {
    // The notice itself is made of folds of its own (below), so it is not one big fold.
    if (item.dataset.folds || item.classList.contains("job-article")) return;
    const head = item.querySelector(":scope > h2, :scope > h3, :scope > summary");
    if (!head) return;
    item.dataset.folds = "1";
    head.tabIndex = 0;
    head.setAttribute("role", "button");
    const folded = true;
    item.classList.toggle("is-folded", folded);
    head.setAttribute("aria-expanded", String(!folded));
    const flip = () => { const now = item.classList.toggle("is-folded"); head.setAttribute("aria-expanded", String(!now)); };
    head.addEventListener("click", flip);
    head.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
  });
  // The notice is one long document: each of its headings becomes a fold of its own.
  const doc = root.querySelector(".job-article .job-document");
  if (doc && !doc.dataset.folds) {
    doc.dataset.folds = "1";
    let fold = null;
    for (const node of [...doc.children]) {
      if (node.matches(".job-document-toc")) { node.hidden = true; continue; }
      if (node.matches("h2")) {
        fold = make("section", "app-fold" + (doc.querySelector(".app-fold") ? " is-folded" : ""));
        node.before(fold);
        fold.append(node);
        node.tabIndex = 0;
        node.setAttribute("role", "button");
        node.setAttribute("aria-expanded", String(!fold.classList.contains("is-folded")));
        const flip = () => { const now = fold.classList.toggle("is-folded"); node.setAttribute("aria-expanded", String(!now)); };
        node.addEventListener("click", flip);
        node.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
      } else if (fold) fold.append(node);
    }
  }
  // The notice comes first, then the checks and tools.
  const first = root.querySelector(".job-detail-sections > .job-article");
  if (first && first.previousElementSibling) first.parentElement.prepend(first);
  const apply = root.querySelector(".job-detail-actions a.is-primary");
  if (apply && !document.querySelector(".app-apply")) {
    const bar = make("div", "app-apply");
    apply.addEventListener("click", () => {});
    bar.append(apply);
    document.body.append(bar);
    document.documentElement.classList.add("app-applying");
  }
  // Save state changes the bookmark: draw the bar again once.
  if (!root.dataset.drawn && document.querySelector(".job-detail-user-actions")) { root.dataset.drawn = "1"; draw(); }
}
function watchJobs() {
  if (path === "/jobs") {
    document.querySelector("main#publicPageRoot")?.before(kindChips);
    drawKinds2();
    new MutationObserver(markCards).observe(document.querySelector("#publicPageRoot"), { childList: true, subtree: true });
    markCards();
    addEventListener("pageshow", markCards);
  }
  if (/^\/jobs\/[^/]+$/.test(path)) {
    new MutationObserver(shapeJob).observe(document.querySelector("#jobDetailRoot"), { childList: true, subtree: true });
    shapeJob();
  }
}

/* ---------- Bottom menu ---------- */
const menu = make("nav", "app-menu");
function drawMenu(here) {
  const tabs = toolsMenu ? TOOL_TABS : TABS;
  menu.setAttribute("aria-label", w("menu"));
  menu.style.setProperty("--tabs", tabs.length);
  menu.replaceChildren(...tabs.map(([key, href, icon, ink]) => {
    const item = make("a");
    item.href = href;
    if (key === here.tab) item.setAttribute("aria-current", "page");
    item.append(inked(icon, ink), make("span", "", w(key)));
    return item;
  }));
}

/* ---------- Today, Alerts and Profile ---------- */
// Read when used: api-config.js may load after this file.
const apiBase = () => window.JPEDIA_CONFIG?.API_BASE_URL || `${location.origin}/api`;
// Renewing the session happens once at a time: two requests that find the session expired together must not both
// renew it (the second renewal would be refused, and the person would look signed out).
let renewing = null;
const renewSession = () => (renewing ||= fetch(`${apiBase()}/auth/refresh`, { method: "POST", credentials: "include" })
  .then((response) => response.ok).catch(() => false).finally(() => { setTimeout(() => { renewing = null; }, 0); }));
async function call(address, options = {}) {
  const ask = () => fetch(`${apiBase()}${address}`, { credentials: "include", ...options });
  let response = await ask();
  if (response.status === 401 && address !== "/auth/refresh" && (await renewSession())) response = await ask();
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) { const error = new Error(`Request failed (${response.status})`); error.status = response.status; throw error; }
  return result;
}
const getData = async (address) => (await call(address)).data;
const hint = () => { try { return localStorage.getItem("sbg-signed-in") === "1"; } catch { return false; } };
const signInAddress = (back) => `/?auth=login&returnTo=${encodeURIComponent(back)}`;
const indiaDay = (value) => new Date(new Date(value).getTime() + 19800000).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
function card(...children) { const item = make("div", "app-card"); item.append(...children); return item; }
function cardLink(href, ...children) { const item = make("a", "app-card app-card-link"); item.href = href; item.append(...children); return item; }
const heading = (text) => make("h2", "app-h", text);
function note(text, link) { const item = make("p", "app-note", text); if (link) { const a = make("a", "", link[0]); a.href = link[1]; item.append(" ", a); } return item; }
function failed() {
  const retry = make("button", "app-main", w("tryAgain"));
  retry.type = "button";
  retry.addEventListener("click", () => { todayData = null; alertItems = null; profileData = null; draw(); });
  return card(make("strong", "", w("loadFail")), retry);
}
function signInCard(back) { const item = card(make("strong", "", w("needSignIn"))); const go = make("a", "app-main", w("signIn")); go.href = signInAddress(back); item.append(go); return item; }

let unread = 0;
function withDot(button) { if (unread > 0) button.classList.add("has-dot"); return button; }
async function loadUnread() {
  if (!hint() || toolsMenu) return;
  try { unread = Math.max(0, Number((await getData("/notifications/unread-count")).count) || 0); draw(); } catch { /* not signed in */ }
}

let todayData = null, profileData = null;
async function drawToday(into) {
  const day = indiaDay(Date.now());
  todayData ||= Promise.all([
    getData(`/jobs?page=1&limit=1&deadlineAfter=${day}`).catch(() => null),
    getData(`/jobs?page=1&limit=50&sort=newest&deadlineAfter=${day}`).catch(() => null),
  ]);
  const [closing, fresh] = await todayData;
  if (!closing && !fresh) todayData = null;
  if (!closing && !fresh) { into.replaceChildren(failed()); return; }
  const parts = [];
  const job = closing?.[0];
  parts.push(heading(w("closing")));
  if (job) {
    const left = daysBetween(day, indiaDay(job.applicationDeadline));
    const when = make("span", left < 5 ? "app-red" : "app-mu", left <= 0 ? w("lastDay") : left === 1 ? w("oneDayLeft") : w("daysLeft").replace("{n}", left));
    const text = make("span", "app-row-text");
    text.append(make("strong", "", job.title), make("span", "", job.organization || ""), when);
    parts.push(cardLink(`/jobs/${encodeURIComponent(job.slug || job._id)}`, text));
  } else parts.push(note(w("noJobs")));
  const yesterday = indiaDay(Date.now() - 86400000);
  const count = (fresh || []).filter((item) => indiaDay(item.publishedAt || item.createdAt || 0) >= yesterday).length;
  const sub = make("span", "app-row-text");
  sub.append(make("strong", "", w("newCard")), make("span", "", count ? w("newSince").replace("{n}", count) : w("nothingNew")));
  const next = make("span", "app-next ink-blue"); next.innerHTML = svg("next");
  const newCard = cardLink("/jobs?sort=newest&deadlineAfter=" + day, inked("jobs", "blue"), sub, next);
  newCard.classList.add("app-card-row");
  parts.push(newCard);
  parts.push(row(["cards", w("daily"), w("dailySub"), "green", "/daily-learning/"]));
  parts.push(heading(w("quick")));
  const grid = make("div", "app-grid");
  for (const [icon, label, ink, href] of [["file", "openFile", "amber", "/tools/open/"], ["user", "formPhoto", "purple", "/tools/photo-resize/"], ["keyboard", "typing", "blue", "/typing/"], ["clipboard", "mockShort", "red", "/mock-tests/"]]) {
    const item = make("a", "app-card app-tile"); item.href = href;
    item.append(inked(icon, ink), make("span", "", w(label)));
    grid.append(item);
  }
  parts.push(grid);
  into.replaceChildren(...parts);
}

let alertItems = null, alertFilter = "all";
async function drawAlerts(into) {
  const load = async () => { alertItems = (await getData("/notifications?page=1&limit=40")) || []; };
  if (!alertItems) {
    try { await load(); } catch (error) { into.replaceChildren(error.status === 401 ? signInCard("/notifications") : failed()); return; }
  }
  const isNew = (item) => Boolean(item.user && !item.read);
  const chips = make("div", "app-tabrow");
  chips.append(tabs([["all", w("all")], ["unread", w("unread")]], alertFilter, (key) => { alertFilter = key; drawAlerts(into); }));
  if (alertItems.some(isNew)) {
    const all = make("button", "app-linkbtn", w("markAll"));
    all.type = "button";
    all.addEventListener("click", async () => { try { await call("/notifications/read-all", { method: "PATCH" }); alertItems.forEach((item) => { item.read = true; }); unread = 0; draw(); drawAlerts(into); } catch { /* try again */ } });
    chips.append(all);
  }
  const shown = alertItems.filter((item) => alertFilter === "all" || isNew(item));
  const today = indiaDay(Date.now());
  const groups = [[w("groupToday"), shown.filter((item) => indiaDay(item.createdAt) === today)], [w("groupEarlier"), shown.filter((item) => indiaDay(item.createdAt) !== today)]];
  const parts = [chips];
  for (const [title, items] of groups) {
    if (!items.length) continue;
    parts.push(heading(title));
    for (const item of items) {
      const job = item.relatedJob;
      const href = job ? `/jobs/${encodeURIComponent(job.slug || job._id || job)}` : "";
      const text = make("span", "app-row-text");
      text.append(make("strong", "", item.title));
      if (item.message) text.append(make("span", "", item.message));
      const body = [text];
      if (isNew(item)) body.unshift(make("span", "app-dot"));
      const box = href ? cardLink(href, ...body) : card(...body);
      box.classList.add("app-card-row");
      if (isNew(item) && item._id) box.addEventListener("click", () => { call(`/notifications/${item._id}/read`, { method: "PATCH" }).catch(() => {}); });
      parts.push(box);
    }
  }
  if (parts.length === 1) parts.push(note(w("noAlerts")));
  into.replaceChildren(...parts);
}

async function drawProfile(into) {
  let user;
  try { profileData ||= getData("/users/me"); user = (await profileData).user; } catch (error) { profileData = null; into.replaceChildren(error.status === 401 || !hint() ? signInCard("/dashboard") : failed()); return; }
  if (!user) { profileData = null; into.replaceChildren(signInCard("/dashboard")); return; }
  const day = indiaDay(Date.now());
  const [saved, count] = await Promise.all([getData("/saved-jobs?page=1&limit=100").catch(() => []), getData("/notifications/unread-count").catch(() => ({ count: 0 }))]);
  const soon = saved.filter((item) => item.applicationDeadline && daysBetween(day, indiaDay(item.applicationDeadline)) >= 0 && daysBetween(day, indiaDay(item.applicationDeadline)) <= 7).length;
  const stat = (value, label, href) => { const item = make("a", "app-stat"); item.href = href; item.append(make("strong", "", String(value)), make("span", "", label)); return item; };
  const name = card(inked("user", "purple"));
  name.classList.add("app-card-row");
  const who = make("span", "app-row-text");
  who.append(make("strong", "", user.name || ""), make("span", "", user.email || ""));
  name.append(who);
  const stats = make("div", "app-stats");
  stats.append(stat(saved.length, w("saved"), "/dashboard/saved"), stat(soon, w("closing"), "/dashboard/saved"), stat(Number(count.count) || 0, w("newAlerts"), "/notifications"));
  const out = row(["back", w("signOut"), "", "red", async () => { try { await call("/auth/logout", { method: "POST" }); } catch { /* the session may already be over */ } try { localStorage.removeItem("sbg-signed-in"); } catch { /* storage unavailable */ } location.assign("/"); }]);
  into.replaceChildren(name, stats, heading(w("aboutYou")),
    row(["user", w("details"), "", "blue", "/profile"]), row(["cap", w("education"), "", "green", "/profile"]), row(["list", w("prefs"), "", "amber", "/dashboard#preferences"]),
    heading(w("account")), row(["bell", w("alertSettings"), "", "amber", "/settings"]), row(["help", w("settings"), "", "purple", "/settings"]), out);
}

/* ---------- More and Practice ---------- */
function languageRow() {
  const box = make("div", "app-row app-language");
  const text = make("span", "app-row-text");
  text.append(make("strong", "", w("language")));
  const chips = make("span", "app-sg");
  for (const [code, name] of LOCALES) {
    const chip = make("button", "", name);
    chip.type = "button";
    chip.lang = code;
    chip.setAttribute("aria-pressed", String(code === locale()));
    chip.addEventListener("click", () => {
      const select = document.querySelector("#localeSelector");
      if (!select || code === locale()) return;
      select.value = code;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    chips.append(chip);
  }
  text.append(chips);
  box.append(inked("language", "purple"), text);
  return box;
}
const switchTo = (mode) => () => { App.setMode(mode); location.href = mode === "tools" ? "/tools/" : "/"; };
const moreRows = () => (toolsMenu ? [
  row(["download", w("offline"), w("offlineSub"), "amber", "/tools/#offlinePack"]),
  languageRow(),
  row(["cap", w("exams"), w("examsSub"), "green", switchTo("student")]),
  row(["help", w("help"), w("helpSub"), "blue", "/faqs"]),
] : [
  row(["people", w("communities"), w("communitiesSub"), "blue", "/communities"]),
  row(["check", w("eligibility"), w("eligibilitySub"), "green", "/services/eligibility"]),
  row(["list", w("tracker"), w("trackerSub"), "red", "/services/tracker"]),
  row(["download", w("offline"), w("offlineSub"), "amber", "/tools/#offlinePack"]),
  languageRow(),
  row(["file", w("onlyTools"), w("onlyToolsSub"), "amber", switchTo("tools")]),
  row(["help", w("help"), w("helpSub"), "blue", "/faqs"]),
]);
const practiceRows = () => [
  row(["cards", w("daily"), w("dailySub"), "green", "/daily-learning/"]),
  row(["clipboard", w("mock"), w("mockSub"), "blue", "/mock-tests/"]),
  row(["keyboard", w("typing"), w("typingSub"), "purple", "/typing/"]),
  row(["book", w("prep"), w("prepSub"), "amber", "/services/preparation"]),
  row(["bolt", w("rush"), w("rushSub"), "red", "/number-rush/"]),
];
const screen = make("main", "app-screen");
let shownScreen = null, screenTurn = 0;
function drawScreen() {
  const name = hub ? (view() === "more" ? "more" : "") : App.screen;
  screen.hidden = !name;
  if (name === "more") {
    const links = make("p", "app-links");
    links.append(...["about", "contact", "privacy", "terms"].map((key) => { const link = make("a", "", w(key)); link.href = `/${key}`; return link; }));
    screen.replaceChildren(...moreRows(), links);
  } else if (name === "practice") screen.replaceChildren(...practiceRows());
  else if (name === "today" || name === "alerts" || name === "profile") {
    // These load their words from the network: show a quiet placeholder, and keep it until they arrive.
    if (shownScreen !== name) screen.replaceChildren(...[0, 1, 2].map(() => { const card = make("div", "app-wait"); card.setAttribute("aria-hidden", "true"); return card; }));
    shownScreen = name;
    const run = { today: drawToday, alerts: drawAlerts, profile: drawProfile }[name];
    const turn = ++screenTurn;
    run(screen).catch(() => { if (turn === screenTurn) screen.replaceChildren(failed()); });
  }
}

/* ---------- Tools home: one view at a time ---------- */
const CATEGORIES = [["", "all"], ["image", "photos"], ["pdf", "pdf"], ["office", "office"], ["other", "other"]];
let category = "";
const kinds = make("div", "app-tabs app-kinds");
kinds.setAttribute("role", "tablist");
function drawKinds() {
  const list = document.querySelector("#allTools");
  if (!list) return;
  list.open = true;
  list.dataset.show = category;
  kinds.replaceChildren(...CATEGORIES.map(([id, key]) => {
    const chip = make("button", "", w(key));
    chip.type = "button";
    chip.setAttribute("role", "tab");
    chip.setAttribute("aria-selected", String(id === category));
    chip.addEventListener("click", () => { category = id; drawKinds(); });
    return chip;
  }));
  if (!kinds.isConnected) list.before(kinds);
}

/* ---------- Choices on the website's own pages: no walls of pills ---------- */
// Few choices: a joined bar. Four to six: underlined tabs. More: one row that opens a searchable list.
// Pills the page script draws later are converted as they appear.
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function openSheet(title, rows, current, choose) {
  const over = make("div", "app-over");
  const dim = make("div", "app-dim");
  const sheet = make("div", "app-pk");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", title);
  const list = make("div", "app-pl");
  const done = () => { over.remove(); document.documentElement.classList.remove("app-sheet"); };
  dim.addEventListener("click", done);
  sheet.append(make("div", "app-grab"), make("h3", "", title));
  if (rows.length > 8) {
    const box = make("label", "app-search");
    const input = make("input");
    input.type = "search";
    input.placeholder = w("search");
    input.addEventListener("input", () => list.querySelectorAll("button").forEach((row) => { row.hidden = !row.textContent.toLowerCase().includes(input.value.toLowerCase()); }));
    box.append(input);
    sheet.append(box);
  }
  for (const [text, key] of rows) {
    const row = make("button", "app-pr", text);
    row.type = "button";
    if (text === current) row.setAttribute("aria-current", "true");
    row.addEventListener("click", () => { choose(key); done(); });
    list.append(row);
  }
  sheet.append(list);
  over.append(dim, sheet);
  document.body.append(over);
  document.documentElement.classList.add("app-sheet");
}
function groupLabel(group) {
  const named = group.getAttribute("aria-label") || group.getAttribute("aria-labelledby") && document.getElementById(group.getAttribute("aria-labelledby"))?.textContent;
  const before = group.previousElementSibling;
  return (named || (before?.matches(".tool-result-label, .tool-field > span, h3, label, p") ? before.textContent : "") || w("choose")).trim();
}
function makePicker(group, items) {
  const label = groupLabel(group);
  const row = make("button", "app-pickrow");
  row.type = "button";
  const text = make("span", "");
  const small = make("span", "app-mu", label);
  const value = make("b", "");
  text.append(small, value);
  row.append(text);
  row.insertAdjacentHTML("beforeend", CHEVRON);
  const refresh = () => { const chosen = items.find((item) => item.getAttribute("aria-pressed") === "true"); value.textContent = chosen ? chosen.textContent.trim() : `${w("choose")}…`; };
  row.addEventListener("click", () => openSheet(label, items.map((item) => [item.textContent.trim(), item]), value.textContent, (item) => item.click()));
  new MutationObserver(refresh).observe(group, { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] });
  refresh();
  group.before(row);
  group.hidden = false;
}
function enhanceChoices() {
  // Groups named by a class, and any other row of pressed-state chips (Daily learning's Day, Week, Month).
  const groups = new Set(document.querySelectorAll(".tool-chips, .mock-chips"));
  for (const chip of document.querySelectorAll("button.tool-chip[aria-pressed]")) if (!chip.parentElement.matches(".tool-family, .page-actions")) groups.add(chip.parentElement);
  for (const group of groups) {
    if (group.dataset.sel) continue;
    const items = [...group.children];
    if (!items.length) continue;
    if (!items.every((item) => item.matches("button[aria-pressed]"))) { group.dataset.sel = "none"; continue; }
    if (items.some((item) => item.matches("[data-pe-color], .pe-color"))) { group.dataset.sel = "swatch"; continue; }
    // Preset sizes that fill a number box are shortcuts to pick from, not a choice to keep on show.
    const kind = items.some((item) => item.matches("[data-target-kb]")) || items.length > 6 ? "pick" : items.length <= 3 ? "bar" : "tabs";
    group.dataset.sel = kind;
    group.classList.add(`sel-${kind}`);
    if (kind === "pick") makePicker(group, items);
  }
}
let enhanceTimer = 0;
function watchChoices() {
  enhanceChoices();
  new MutationObserver(() => { clearTimeout(enhanceTimer); enhanceTimer = setTimeout(enhanceChoices, 60); }).observe(document.body, { childList: true, subtree: true });
}

/* ---------- First question ---------- */
function ask() {
  if (App.mode || path !== "/" || location.search || location.hash) return;
  const box = make("main", "app-first");
  const choose = (mode) => () => {
    App.setMode(mode);
    if (mode === "tools") { location.replace("/tools/"); return; }
    App.mode = "student";
    box.remove();
    document.documentElement.classList.remove("app-asking");
  };
  box.append(make("h1", "", "Set Become Get"), make("p", "", w("ask")),
    row(["cap", w("askStudent"), w("askStudentSub"), "green", choose("student")]),
    row(["file", w("askTools"), w("askToolsSub"), "amber", choose("tools")]),
    make("p", "app-first-note", w("askNote")));
  document.documentElement.classList.add("app-asking");
  document.body.append(box);
}

/* ---------- Saving and sharing a finished file ---------- */
// The app's web view ignores download links. On Android the app's own SaveFile part writes the file to Downloads or
// opens the share sheet; on iPhone the share sheet does both ("Save to Files"). Nothing is uploaded either way.
let toastTimer;
function toast(text, link) {
  document.querySelector(".app-toast")?.remove();
  const box = make("div", "app-toast", text);
  box.setAttribute("role", "status");
  if (link) { const item = make("a", "", link[0]); item.href = link[1]; box.append(" ", item); }
  document.body.append(box);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.remove(), 6000);
}
const native = () => (window.Capacitor?.isPluginAvailable?.("SaveFile") ? (method, options) => window.Capacitor.nativePromise("SaveFile", method, options) : null);
const PIECE = 768 * 1024; // a multiple of 3, so the base64 pieces join up
const base64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
async function keep(link, share) {
  const blob = window.SetBGetToolKit?.blobAt(link.href);
  if (!blob) { toast(w("saveFailed")); return; }
  const name = link.download || "file";
  const call = native();
  if (call) {
    const { id } = await call("begin", { name, type: blob.type || "application/octet-stream" });
    for (let at = 0; at < blob.size; at += PIECE) await call("append", { id, data: await base64(blob.slice(at, at + PIECE)) });
    const done = await call(share ? "share" : "save", { id });
    if (!share && done?.saved) toast(w("savedIn").replace("{name}", done.name || name));
    return;
  }
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  toast(w("updateApp"), [w("update"), "/app/"]);
}
App.keep = (link, share) => keepOnce(link, share);   // the photo editor saves and shares through this
let keeping = false;
async function keepOnce(link, share) {
  if (keeping) return;
  keeping = true;
  dock.querySelectorAll("button").forEach((button) => { button.disabled = true; });
  try { await keep(link, share); }
  catch (error) { if (error?.name !== "AbortError") { console.error("Could not save the file:", error); toast(w("saveFailed")); } }
  finally { keeping = false; dock.querySelectorAll("button").forEach((button) => { button.disabled = false; }); }
}
const dock = make("div", "app-dock");
dock.hidden = true;
let docked = null;
// One finished file: Save and Share sit at the bottom. Several (a text file and a PDF): each keeps its own button.
function showDock() {
  const ready = [...document.querySelectorAll(".tool-download")].filter((link) => link.matches("a[href^='blob:']") && !link.hidden && !link.closest("[hidden]"));
  const next = ready.length === 1 ? ready[0] : null;
  if (next !== docked) {
    docked?.classList.remove("is-docked");
    next?.classList.add("is-docked");
    docked = next;
  }
  dock.hidden = !next;
  document.documentElement.classList.toggle("app-done", Boolean(next));
}
function drawDock() {
  const button = (key, share, cls) => { const item = make("button", cls, w(key)); item.type = "button"; item.addEventListener("click", () => docked && keepOnce(docked, share)); return item; };
  dock.replaceChildren(button("save", false, "app-main"), button("share", true, "app-main is-plain"));
}
function watchResults() {
  document.body.append(dock);
  new MutationObserver(showDock).observe(document.querySelector("main.tool-page"), { subtree: true, childList: true, attributes: true, attributeFilter: ["href", "hidden"] });
  showDock();
}
document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a[download][href^='blob:']");
  if (!link) return;
  event.preventDefault();
  keepOnce(link, false);
});

/* ---------- Draw, and draw again when the words or the view change ---------- */
let shownView = null;
function draw() {
  const here = place();
  if (hub) document.body.dataset.view = view();
  drawTop(here);
  drawMenu(here);
  drawDock();
  drawScreen();
  if (hub) drawKinds();
  if (path === "/jobs") drawKinds2();
  // A new view starts at its top, not where the last one was.
  if (hub && shownView !== null && shownView !== view()) requestAnimationFrame(() => scrollTo(0, 0));
  shownView = view();
}
function start() {
  document.body.prepend(top);
  if (App.screen) document.documentElement.classList.add("app-own");
  if (!path.startsWith("/communities/")) document.documentElement.classList.add("app-titled");
  top.after(screen);
  document.body.append(menu);
  draw();
  if (!document.querySelector(".app-first")) ask();
  requestAnimationFrame(() => document.documentElement.classList.remove("app-booting"));
  addEventListener("hashchange", draw);
  document.addEventListener("setbget:localechange", draw);
  App.redraw = draw;
  // The menu makes way for the keyboard.
  const typing = () => document.documentElement.classList.toggle("app-typing", Boolean(document.activeElement?.matches?.('textarea, [contenteditable="true"], input:not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="button"])')));
  document.addEventListener("focusin", typing);
  document.addEventListener("focusout", () => setTimeout(typing, 50));
  // The photo editor has its own Save and Share in its Export panel, and takes the whole screen.
  if (openedTool() && openedTool() !== "photo-studio") watchResults();
  // The photo editor needs the whole screen: its own tool strip stands where the menu would be.
  if (openedTool() === "photo-studio") document.documentElement.classList.add("app-editor");
  document.addEventListener("setbget:filechosen", () => setTimeout(draw, 0));
  watchJobs();
  watchChoices();
  loadUnread();
  // Page scripts may still be putting in the chosen language.
  document.addEventListener("DOMContentLoaded", draw, { once: true });
  addEventListener("load", () => { draw(); if (hub && location.hash) scrollTo(0, 0); }, { once: true });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
})();
