/* Typing Arena: a timed English typing test on paper. */
(() => {
  // Level 2: frequently used, real English words (duplicates are removed automatically).
  const BANK = [...new Set(`about above across after again against almost along always among answer around attend balance before behind below better between board bring build business button careful carry centre certain change check choose clean clear close coffee college common company complete control correct country course create current customer daily dance decide delay deliver desk detail develop different direct doctor double draft drive during early earn easy effort email employ enough enter equal event every exact example expect explain family farmer father field final finish follow forest forward friend future garden gather general glass govern ground group growth guide handle happen health heavy helpful history honest hospital household however human idea important improve include income indeed inform inside instead interest island journey judge kitchen knowledge language large later laugh leader learn leave letter library listen little local machine manage market matter mean measure medical member memory method middle minute mission modern money month mother mountain move music nation nature nearby necessary neighbour never night normal notice number office often online open order other outside owner paper parent party patient pattern payment period person place plain planet plant please point police poor popular position possible power practice prepare present pretty price prime private problem process produce program project proper protect provide public purpose quality question quiet quick radio raise range reach ready reason receive record reduce region remain remember repair repeat report require rest result return review right river round route safe salary same school science season second secret select sense service several share shop short should simple single sister small smooth social society solve sound source speak special speed spend spring square staff stand start station stay steady stone store story street strong student study subject success sudden summer supply support sure system table teacher team tell thank thing think third those though thought through ticket tight today together tomorrow toward town trade train travel trouble trust truth under unit until upon urgent usual valley value various view village visit voice wait walk warm watch water weather week weight welcome western whole window winter within without woman wonder worker world worry write yellow young time work home state exam date result list post apply skill learn light target goal focus level point rule law court bank road energy food plan test rank score merit seat`.split(/\s+/).filter(Boolean))];
  const $ = (selector) => document.querySelector(selector);
  const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
  const STORE = "setbget-typing-best";
  const readBest = () => { try { return Number(localStorage.getItem(STORE)) || 0; } catch { return 0; } };
  const saveBest = (value) => { try { localStorage.setItem(STORE, String(value)); } catch { /* storage unavailable */ } };

  // Key sounds are real recordings (embedded at the bottom of this file as small base64 sprites),
  // so no audio files need to be hosted. Modes: Mechanical, Mechanical 2, typewriter, or off.
  const SOUND_STORE = "setbget-typing-sound";
  const SOUND_MODES = ["mechanical", "mechanicalTwo", "typewriter", "off"];
  const SOUND_LABELS = { mechanical: "Sound: Mechanical", mechanicalTwo: "Sound: Mechanical 2", typewriter: "Sound: Typewriter", off: "Sound: Off" };
  const readSound = () => {
    try {
      const saved = localStorage.getItem(SOUND_STORE);
      return SOUND_MODES.includes(saved) ? saved : "mechanical";
    } catch { return "mechanical"; }
  };
  let soundMode = readSound();
  let audio = null;
  let audioBroken = false;
  let keyHeard = false;
  const decoded = {};
  const lastClip = {};

  const base64Bytes = (text) => {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  };
  // One shared audio context. Browsers keep it suspended until the first key press or click.
  function audioContext() {
    if (audioBroken) return null;
    if (!audio) {
      const Engine = window.AudioContext || window.webkitAudioContext;
      if (!Engine) { audioBroken = true; return null; }
      try { audio = new Engine({ latencyHint: "interactive" }); } catch {
        try { audio = new Engine(); } catch { audioBroken = true; return null; }
      }
    }
    return audio;
  }
  // Decodes one sound set once and keeps it ready, so a key press never waits.
  function loadSet(mode) {
    if (mode === "off" || mode in decoded) return;
    const spec = SOUND_SETS[mode];
    const ctx = audioContext();
    if (!spec || !ctx) return;
    decoded[mode] = null;
    const done = (buffer) => {
      const normal = spec.clips.map((clip, i) => i).filter((i) => !spec.deep.includes(i));
      decoded[mode] = { buffer, clips: spec.clips, deep: spec.deep, normal: normal.length ? normal : spec.clips.map((clip, i) => i) };
    };
    const fail = () => { decoded[mode] = false; };
    try {
      const result = ctx.decodeAudioData(base64Bytes(spec.data), done, fail);
      if (result && result.catch) result.catch(fail);
    } catch { fail(); }
  }
  const pickClip = (mode, pool) => {
    let index = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && index === lastClip[mode]) index = pool[(pool.indexOf(index) + 1) % pool.length];
    lastClip[mode] = index;
    return index;
  };
  // kind: "key", "space" or "back". Each press plays a real recorded click, varied a little so it never sounds like a loop.
  function playKey(kind) {
    if (soundMode === "off") return;
    const ctx = audioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => { /* ignored */ });
    loadSet(soundMode);
    const set = decoded[soundMode];
    if (!set) return;
    const clip = set.clips[pickClip(soundMode, kind === "space" ? set.deep : set.normal)];
    const source = ctx.createBufferSource();
    source.buffer = set.buffer;
    source.playbackRate.value = (kind === "space" ? 0.94 : kind === "back" ? 1.07 : 1) * (0.97 + Math.random() * 0.06);
    const volume = ctx.createGain();
    volume.gain.value = (kind === "back" ? 0.65 : 1) * (0.88 + Math.random() * 0.12);
    source.connect(volume);
    volume.connect(ctx.destination);
    source.start(0, clip[0], clip[1]);
  }
  const SOUND_NAMES = { mechanical: "Mechanical", mechanicalTwo: "Mechanical 2", typewriter: "Typewriter", off: "Off" };
  let soundTrigger = null;
  let soundMenu = null;
  // Keeps the button label and the list of options in step with the chosen sound.
  function showSound() {
    if (soundTrigger) {
      soundTrigger.textContent = `${SOUND_LABELS[soundMode]} \u25BE`;
      soundTrigger.setAttribute("aria-pressed", String(soundMode !== "off"));
      soundTrigger.title = "Choose the key sound (F2 switches to the next one)";
    }
    if (soundMenu) {
      soundMenu.querySelectorAll("[data-sound]").forEach((option) => {
        const on = option.dataset.sound === soundMode;
        option.setAttribute("aria-selected", String(on));
        option.setAttribute("aria-pressed", String(on));
      });
    }
  }
  function chooseSound(mode) {
    if (!SOUND_MODES.includes(mode)) return;
    soundMode = mode;
    try { localStorage.setItem(SOUND_STORE, soundMode); } catch { /* storage unavailable */ }
    showSound();
    loadSet(soundMode);
    playKey("key");
  }
  function cycleSound() {
    chooseSound(SOUND_MODES[(SOUND_MODES.indexOf(soundMode) + 1) % SOUND_MODES.length]);
  }
  // First background colour found on the button or the elements around it, so the list matches the page paper.
  function paperColour(element) {
    for (let node = element; node; node = node.parentElement) {
      const colour = getComputedStyle(node).backgroundColor;
      if (colour && colour !== "transparent" && !/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)/.test(colour)) return colour;
    }
    return "#fff";
  }
  // Turns the sound chip into a dropdown. The options reuse the page's own chip style.
  function buildSoundMenu(button, input) {
    soundTrigger = button;
    const wrap = document.createElement("div");
    wrap.className = "typing-sound";
    wrap.style.cssText = "position:relative;display:inline-block;";
    button.parentNode.insertBefore(wrap, button);
    wrap.append(button);
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");

    const menu = document.createElement("div");
    menu.id = "typingSoundMenu";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", "Key sound");
    menu.style.cssText = [
      "display:none", "position:absolute", "top:calc(100% + 6px)", "left:0", "z-index:30", "gap:4px", "padding:6px",
      "width:max-content", "min-width:100%", "max-width:min(86vw,260px)", "box-sizing:border-box", "border-radius:20px",
      `background:${paperColour(wrap)}`, "border:1px solid rgba(0,0,0,.2)", "border:1px solid color-mix(in srgb, currentColor 28%, transparent)",
      "box-shadow:0 10px 28px rgba(0,0,0,.16)",
    ].join(";");
    wrap.append(menu);
    soundMenu = menu;

    const isOpen = () => menu.style.display !== "none";
    const options = SOUND_MODES.map((mode) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = button.className || "tool-chip";
      option.dataset.sound = mode;
      option.setAttribute("role", "option");
      option.textContent = SOUND_NAMES[mode];
      option.style.cssText = "display:block;width:100%;margin:0;text-align:left;white-space:nowrap;";
      option.addEventListener("click", () => { chooseSound(mode); closeMenu(true); });
      menu.append(option);
      return option;
    });
    function openMenu() {
      menu.style.display = "grid";
      menu.style.left = "0";
      menu.style.right = "auto";
      // Keep the list on the screen on narrow phones.
      if (menu.getBoundingClientRect().right > window.innerWidth - 8) { menu.style.left = "auto"; menu.style.right = "0"; }
      button.setAttribute("aria-expanded", "true");
      const chosen = options.find((option) => option.dataset.sound === soundMode) || options[0];
      chosen.focus({ preventScroll: true });
    }
    function closeMenu(refocus) {
      menu.style.display = "none";
      button.setAttribute("aria-expanded", "false");
      if (refocus) input.focus({ preventScroll: true });
    }
    button.addEventListener("click", () => { if (isOpen()) closeMenu(false); else openMenu(); });
    wrap.addEventListener("keydown", (event) => {
      const open = isOpen();
      if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); closeMenu(true); return; }
      if (event.key === "Tab" && open) { closeMenu(false); return; }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      if (!open) { openMenu(); return; }
      const at = options.indexOf(document.activeElement);
      let next = at;
      if (event.key === "ArrowDown") next = at < 0 ? 0 : (at + 1) % options.length;
      else if (event.key === "ArrowUp") next = at < 0 ? options.length - 1 : (at - 1 + options.length) % options.length;
      else if (event.key === "Home") next = 0;
      else next = options.length - 1;
      options[next].focus({ preventScroll: true });
    });
    document.addEventListener("pointerdown", (event) => { if (isOpen() && !wrap.contains(event.target)) closeMenu(false); });
  }

  // Level 1: short sensible phrases using only A S D F G H J K L.
  // The filter below drops any phrase that uses another letter.
  const HOME = [
    "a flag falls", "a glass flask falls", "half a salad has salsa",
    "ask a glad gal", "all halls had flags", "a flask has gas",
    "a sash has a flag", "all gals ask all lads", "a sad gal asks half a salad",
    "a glad lass adds salsa", "a lad adds ash as a gal asks", "a hall has all flags",
    "a lass has a glass flask", "a lad has a salad", "a gal shall dash as a flag falls",
    "all lads shall ask all gals", "a glad gal has half a salad",
    "a sad lass falls as a flask falls", "a gal asks a sad lass",
    "all glass flasks had gas", "a lass had a salad as a gal had salsa",
    "ask a lass as a flag falls", "a glad lass has a flask",
    "a lad falls as a hall has a flash", "all halls shall add flags",
    "half a glass has ash", "a gal has a sash as a lass has a flag",
    "all lads add half a glass", "a glad hag has a salad", "gas falls as ash falls",
    "a lad had a glass as a gal had a flask", "all gals shall dash as a flag falls",
    "a lass has salsa as a lad has a salad", "a sash falls as a glad gal asks",
    "half a hall has glass flasks", "a lad asks a lass as all gals ask",
    "a sad lad adds salsa", "all glass flasks shall fall",
    "a lass had a flask as a lad had a flag", "a glad lad asks a gal as a flag falls",
  ].filter((phrase) => /^[asdfghjkl ]+$/.test(phrase));

  // Level 3: coherent everyday passages with no placeholders.
  const PLAIN = [
    "Priya woke up early on Monday because she had an important test at school. She quickly packed her bag, ate a light breakfast and walked to the bus stop with her younger brother. The bus was a little late, but they still reached the gate before the bell rang. By afternoon she felt relieved, because the questions were much easier than she had feared.",
    "Learning to type well takes steady practice rather than sudden effort. It is better to practise for fifteen minutes every day than for two hours once a week. Sit up straight, keep your wrists relaxed and look at the screen instead of the keys. Speed will come slowly, but accuracy must always come first.",
    "The weekly market in our village starts at sunrise and closes before noon. Farmers bring fresh vegetables, fruit and milk from the nearby fields, while others sell clothes and cooking pots. My grandmother always visits the same stall for tomatoes because the owner knows exactly how she likes them. We usually return home with more things than we planned to buy.",
    "When the rain began, everyone in the office moved closer to the windows to watch the street fill with water. Traffic slowed to a crawl, and a few people called home to say they would be late. By six o'clock the rain had stopped, and the evening air felt cool and fresh. Most of the staff decided to walk to the station instead of waiting for a taxi.",
    "A good library is more than a room full of books. It is a quiet place where students can read, think and prepare for their examinations without distraction. The librarian at our college helps new members find the right books and reminds everyone to return them on time. Many of us now spend more hours there than in the canteen.",
    "Last month, I started my first job at a small company that repairs computers. On the first day, my manager showed me around the workshop and introduced me to the team. Everyone was friendly, though I was nervous about making mistakes. By the end of the week, I had learned how to open a laptop safely and replace a damaged screen.",
    "Making tea at home is simple, but a few small details make a big difference. First, boil fresh water and warm the pot before adding the leaves. Let the tea rest for three or four minutes, then pour it through a strainer. If you like it sweet, add sugar after tasting, not before.",
    "Our neighbour, Mr. Banerjee, has been teaching children in the evenings for almost twenty years. He does not charge any fee, and he says that the best reward is seeing a student succeed. Some of his former pupils are now doctors, engineers and teachers. Whenever they visit the town, they stop by to thank him.",
    "Drinking enough water is one of the easiest ways to stay healthy. It helps the body control its temperature, keeps the skin fresh and supports clear thinking during long hours of study. Keep a bottle on your desk and take a few sips every hour. If your work involves heat or exercise, you will need even more.",
    "My phone stopped working yesterday, so I took it to the repair shop near the bus stand. The technician said the battery was old and needed to be replaced. I asked how long it would take, and he promised it would be ready in an hour. While I waited, I read the newspaper and watched the traffic go by.",
    "Before an examination, it helps to make a simple plan for the last week. Divide the syllabus into small parts, and give the weaker subjects a little more time. Take short breaks, sleep well at night and avoid last-minute worry. On the day of the test, read each question carefully before you begin to write.",
    "The festival begins this Friday, and the whole neighbourhood has been busy with preparations. Children are helping to hang lights along the street, while the elders decide who will cook for the evening meal. Shops are crowded with people buying sweets and new clothes. Even those who are tired from work smile when they hear the drums in the distance.",
    "Planting a small garden on the balcony does not need much space or money. Old buckets and plastic bottles can be used as pots if they have holes at the bottom. Herbs such as mint and coriander grow quickly and need only a few hours of sunlight each day. Water them gently in the morning, and you will soon have fresh leaves for the kitchen.",
    "Ravi cycles to college every day, and the ride takes him about twenty minutes. He enjoys the quiet road beside the canal, especially in the early morning when the air is cool. Once, his chain broke halfway, and a friendly shopkeeper repaired it for free. Since then, he always carries a small set of tools in his bag.",
    "Good emails are short, polite and clear. Begin with a brief greeting, state the purpose in the first line and mention any dates or documents the reader needs. End with a simple thank-you, and check the spelling before you press send. A well-written message saves time for everyone involved.",
    "On Sundays, my family gathers at my aunt's house for lunch. The kitchen smells of rice, lentils and fried fish, and the children play cricket in the yard while the adults talk. After the meal, we sit together and listen to old stories about the town. Nobody wants to leave when the sun begins to set.",
  ];

  // Level 4: practical data. Placeholders are filled fresh on every run.
  const NUMBERS = [
    "Invoice {ref} was issued to {name} on {date} for {n} notebooks and {d} boxes of ballpoint pens. The total amount payable is Rs. {money}, and payment is due by {date}. A discount of {d}% applies if the full amount is received within seven days.",
    "The reservation counter at {place} station opens at {time} and closes at {time}, Monday to Saturday. Passengers booking {d} or more tickets must show an identity card. Ticket reference {ref} cannot be cancelled after {date}, and a refund of {pct}% applies before that.",
    "The quarterly report shows that sales rose by {d}% compared with the same period last year. The {place} branch recorded {n} orders, while the {place} branch recorded {n} orders. The full report, number {ref}, will be reviewed on {date} at {time}.",
    "{name} scored {pct}% in the half-yearly examination and attended {pct}% of the classes this term. The next parent meeting will be held on {date} at {time}, and the fee of Rs. {fee} for the second term must be paid before {date}.",
    "Your parcel {ref} was dispatched from {place} on {date} and weighs {d}.{d} kg. It should reach the {place} hub by {date}. Delivery charges of Rs. {fee} are payable at the door, so please keep the exact amount ready.",
    "A deposit of Rs. {money} was made into the savings account of {name} on {date}. The account earns interest at {d}.{d}% per year, and the next interest credit is due on {date}. Please quote account reference {ref} in all messages to the branch.",
    "The new storeroom at the {place} office measures {d}.{d} metres by {d}.{d} metres and can hold about {n} files. Work began on {date}, and the contractor expects to finish by {date}. The estimated cost is Rs. {money}, including {d}% for unforeseen expenses.",
    "During the month ending {date}, the college library issued {n} books to its members. Books not returned within {d} weeks will attract a fine of Rs. {d} per day. Membership card {ref} must be shown at the counter, which opens at {time}.",
    "Your appointment with Dr. {name} is fixed for {date} at {time}. Please bring report {ref}, your identity card and a fee of Rs. {fee}. The clinic is closed on Sundays, and patients arriving more than 20 minutes late may be asked to rebook.",
    "Stock check on {date}: {n} units of item {ref} were found in the warehouse at {place}, against {n} units shown in the register. The difference will be examined by {name}, and a report will be submitted by {date}.",
    "Booking {ref} confirms {d} passengers travelling from {place} to {place} on {date}. Check-in opens at {time}, and boarding begins at {time}. Each passenger may carry one bag of up to 15 kg, and the total fare paid was Rs. {money}.",
    "The electricity bill for the month ending {date} shows {n} units consumed. The amount payable is Rs. {money}, and the last date for payment without a late fee is {date}. Please quote consumer number {ref} when contacting the helpline.",
    "In a survey of {n} households in {place}, {pct}% said that they use mobile banking, and {pct}% said that they have internet access at home. The survey report, number {ref}, was released on {date}.",
    "The water tank at the {place} campus holds {n} litres and is cleaned every {d} months. The last cleaning was on {date}, as recorded in register {ref}, and the next one is due on {date}. Any leakage should be reported to {name} at once.",
  ];

  // Level 5: formal, structured, professional and exam-style writing.
  const EXAM = [
    "Ref. No. {ref}: The undersigned is directed to state that {n} posts (including {d} reserved) have been sanctioned for the current year. Applications are invited from eligible candidates and must reach this office on or before {date}. Incomplete forms shall be rejected without notice.",
    "A fee of Rs. {fee}/- must be paid online on or before {date}; payment made after that date will attract a late charge of {d}%. The fee, once paid, is neither refundable nor transferable. Candidates are advised to retain the e-receipt (Ref. {ref}) until the process is complete.",
    "Shri/Smt. {name}, Assistant (Grade-II), is hereby transferred to {place} with effect from {date}, in the interest of administration. The officer shall hand over charge to {name} and report to the new office within {d} days of relieving. This order issues with the approval of the competent authority.",
    "Candidates are requested to submit the following documents: (a) proof of date of birth, (b) educational certificates, (c) caste or category certificate, if applicable, and (d) {d} recent passport-size photographs. All documents must be self-attested and sent by registered post to the address given in the notification.",
    "Subject: Release of Rs. {money}/- for repair and maintenance of the {place} office building - reg. Sir/Madam, with reference to your letter dated {date}, I am to convey the sanction of the competent authority for the above amount. The expenditure shall be met from the budget head approved for the current financial year.",
    "The e-mail dated {date} [Ref. {ref}] may please be treated as urgent & confidential. All concerned officers are requested to take the necessary action within {d} working days and to submit a compliance report to the undersigned. Any delay must be explained in writing.",
    "Note: Candidates scoring below {pct} marks (out of 100) in the written test shall not be called for the interview/skill test. The final merit list will be prepared on the basis of the total marks obtained, and the decision of the Board shall be final and binding. The result will be published on {date}.",
    "Digital literacy has become an essential skill in modern governance; citizens who can use online services save both time and money. However, the benefits are unevenly distributed, because rural areas often lack reliable internet access and trained staff. Therefore, policy makers should invest in infrastructure, training programmes and local-language content to ensure inclusive growth.",
    "Minutes of the meeting held on {date} at {time} in the conference hall, {place}: The Chairperson, {name}, welcomed the members and presented the agenda (Item Nos. 1-{d}). After detailed discussion, it was resolved that the proposal be approved, subject to the availability of funds. The next meeting is scheduled for {date}.",
    "Sir/Madam, I respectfully submit that I wish to apply for the post of Junior Assistant advertised vide Notification No. {ref}. I hold a bachelor's degree with {pct}% marks and can type at a speed of 35 words per minute. I have enclosed my certificates and shall be grateful if my application is kindly considered. Yours faithfully, {name}.",
    "In accordance with Rule {d}({d}), every institution shall maintain proper records of income and expenditure, and these records must be open to inspection by the auditor. Any violation will be punishable with a fine of up to Rs. {money}/-, besides such other action as may be taken under the rules.",
    "The committee reviewed the performance of {n} schools across {d} districts during the last academic session. It observed that average attendance improved to {pct}%, although the pass rate remained uneven. Accordingly, it recommends (i) additional training for teachers, (ii) regular monitoring of results, and (iii) timely distribution of textbooks.",
    "NOTICE: The office will remain closed on {date} on account of a local holiday. All pending work shall be disposed of on the next working day. Staff members are directed to keep their identity cards visible at all times inside the premises; those who fail to comply may face disciplinary action.",
    "Instructions to candidates (Admit Card No. {ref}): Candidates must report at the examination centre by {time}. The gates will close at {time}, and no candidate will be allowed to enter after that time. Mobile phones, calculators and smart watches are strictly prohibited inside the examination hall.",
  ];

  const pick = (items) => items[Math.floor(Math.random() * items.length)];
  const between = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
  const pad = (value) => String(value).padStart(2, "0");
  const shuffle = (items) => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  // Indian digit grouping: 42317 -> 42,317 and 950000 -> 9,50,000.
  const grouped = (value) => {
    const digits = String(Math.round(value));
    if (digits.length <= 3) return digits;
    return `${digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${digits.slice(-3)}`;
  };
  const DAY = 86400000;
  const formatDate = (ms) => {
    const day = new Date(ms);
    return `${pad(day.getUTCDate())}/${pad(day.getUTCMonth() + 1)}/${day.getUTCFullYear()}`;
  };
  const clock = (minutes) => {
    const hour = Math.floor(minutes / 60);
    return `${hour % 12 || 12}:${pad(minutes % 60)} ${hour < 12 ? "am" : "pm"}`;
  };
  const NAMES = ["A. Das", "R. Sharma", "S. Khatun", "P. Mondal", "K. Singh", "M. Roy", "N. Ghosh", "T. Sen", "D. Mukherjee", "B. Chatterjee", "S. Gupta", "J. Biswas", "R. Thapa", "L. Hembram", "V. Reddy", "P. Nair", "H. Ahmed", "S. Pradhan", "C. Iyer", "G. Barman", "A. Kumar", "M. Das", "F. Begum", "R. Tamang"];
  const PLACES = ["Nadia", "Patna", "Ranchi", "Siliguri", "Cuttack", "Guwahati", "Jalpaiguri", "Kolkata", "Bhubaneswar", "Gangtok", "Malda", "Howrah", "Dhanbad", "Bardhaman", "Darjeeling", "Raipur", "Lucknow", "Jaipur", "Pune", "Nagpur", "Agartala", "Shillong", "Durgapur", "Asansol"];
  const CODES = ["ADM", "EST", "FIN", "REC", "ACC", "EXM", "PER", "STR"];
  // Names and places do not repeat inside one passage.
  const unique = (list, ctx, slot) => {
    const used = ctx[slot] || (ctx[slot] = new Set());
    const free = list.filter((item) => !used.has(item));
    const choice = pick(free.length ? free : list);
    used.add(choice);
    return choice;
  };
  // Each generator may receive a per-passage context so dates and times run forward in order.
  const FILL = {
    n: () => { const roll = Math.random(); return roll < 0.35 ? between(12, 99) : roll < 0.8 ? between(100, 999) : between(1000, 4800); },
    d: () => between(2, 9),
    money: () => { const roll = Math.random(); return grouped(roll < 0.6 ? between(10, 999) * 50 : roll < 0.9 ? between(10, 400) * 250 : between(5, 95) * 10000); },
    fee: () => grouped(between(2, 30) * 50),
    pct: () => between(35, 96),
    date: (ctx = {}) => {
      const next = ctx.date ? ctx.date + between(2, 40) * DAY : Date.UTC(new Date().getFullYear(), between(0, 11), between(1, 28));
      ctx.date = next;
      return formatDate(next);
    },
    time: (ctx = {}) => {
      const next = ctx.time ? ctx.time + between(2, 12) * 15 : between(32, 44) * 15;
      ctx.time = next;
      return clock(next);
    },
    ref: () => `${pick(CODES)}-${between(100, 999)}/${pad((new Date().getFullYear() - between(0, 2)) % 100)}`,
    name: (ctx = {}) => unique(NAMES, ctx, "names"),
    place: (ctx = {}) => unique(PLACES, ctx, "places"),
  };
  function fill(text) {
    const ctx = {};
    return text.replace(/\{(\w+)\}/g, (match, key) => String((FILL[key] || FILL.n)(ctx)));
  }
  function words(next) {
    const list = [];
    while (list.length < 300) {
      const word = next();
      if (word === list[list.length - 1]) continue;
      list.push(word);
    }
    return list;
  }
  // Draws every word once in random order before any word comes back.
  const bagOf = (items) => {
    let queue = [];
    return () => {
      if (!queue.length) queue = shuffle(items);
      return queue.pop();
    };
  };
  function passage(bank) {
    const list = [];
    let queue = [];
    let last = null;
    while (list.length < 300) {
      if (!queue.length) {
        queue = shuffle(bank);
        if (queue.length > 1 && queue[queue.length - 1] === last) [queue[0], queue[queue.length - 1]] = [queue[queue.length - 1], queue[0]];
      }
      last = queue.pop();
      list.push(...fill(last).split(/\s+/).filter(Boolean));
    }
    return list;
  }
  // Each level asks for more of the keyboard than the one before.
  const LEVELS = [
    { speed: 15, accuracy: 90, make: () => passage(HOME) },
    { speed: 22, accuracy: 90, make: () => words(bagOf(BANK)) },
    { speed: 25, accuracy: 92, make: () => passage(PLAIN) },
    { speed: 28, accuracy: 93, make: () => passage(NUMBERS) },
    { speed: 30, accuracy: 95, make: () => passage(EXAM) },
  ];
  const LEVEL_STORE = "setbget-typing-level";
  const readUnlocked = () => { try { return Math.min(LEVELS.length, Math.max(1, Number(localStorage.getItem(LEVEL_STORE)) || 1)); } catch { return 1; } };
  let unlocked = readUnlocked();
  let level = unlocked;
  function showLevels() {
    document.querySelectorAll("[data-level]").forEach((chip) => {
      const number = Number(chip.dataset.level);
      chip.disabled = number > unlocked;
      chip.setAttribute("aria-pressed", String(number === level));
    });
    const goal = LEVELS[level - 1];
    $("#typingGoal").textContent = `${T(`level${level}`)} · ${T("levelGoal", { w: goal.speed, a: goal.accuracy })}`;
  }

  // Where a speed stands, from the lowest words per minute of each rank.
  const RANKS = [["rankBeginner", 0], ["rankAverage", 25], ["rankIntermediate", 40], ["rankAdvanced", 55]];
  const LAST_STORE = "setbget-typing-last";
  function showRank(score) {
    const at = RANKS.reduce((found, rank, i) => (score >= rank[1] ? i : found), 0);
    $("#slipRank").replaceChildren(...RANKS.map(([key], i) => {
      const step = document.createElement("li");
      step.append(Object.assign(document.createElement("span"), { textContent: T(key) }));
      if (i <= at) step.className = "is-reached";
      if (i === at) step.setAttribute("aria-current", "true");
      return step;
    }));
    const next = RANKS[at + 1];
    const notes = [next ? T("rankNext", { w: next[1] - score, rank: T(next[0]) }) : T("rankTop")];
    let last = null;
    try {
      last = localStorage.getItem(LAST_STORE);
      localStorage.setItem(LAST_STORE, String(score));
    } catch { /* storage unavailable */ }
    if (last !== null) {
      const change = score - Number(last);
      notes.push(T("sinceLast", { w: change > 0 ? `+${change}` : String(change) }));
    }
    $("#slipRankNote").textContent = notes.join(" ");
  }

  let length = 60;
  let state;
  let timer = null;

  function fresh() {
    return { list: LEVELS[level - 1].make(), index: 0, top: 0, typed: "", results: [], good: 0, keys: 0, wrong: 0, miss: {}, started: 0, elapsed: 0, over: false };
  }
  const target = () => state.list[state.index] || "";
  const prefixLength = (a, b) => {
    const max = Math.min(a.length, b.length);
    let i = 0;
    while (i < max && a[i] === b[i]) i += 1;
    return i;
  };
  // Characters of finished correct words, plus the correct start of the word being typed.
  const goodChars = () => state.good + (target().startsWith(state.typed) ? state.typed.length : 0);
  const wpm = () => (state.elapsed < 1 ? 0 : Math.round(goodChars() / 5 / (Math.max(state.elapsed, 3) / 60)));
  const accuracy = () => (state.keys ? Math.max(0, Math.round(((state.keys - state.wrong) / state.keys) * 100)) : 100);
  const noteMiss = (character) => {
    if (character && character.trim()) state.miss[character] = (state.miss[character] || 0) + 1;
  };

  // The word box shows LINES lines. The line being typed is always the top line: when it ends,
  // the next line moves up into its place, so the eyes never have to jump back across the paper.
  const LINES = 3;
  const WINDOW = 60;
  function buildWord(position) {
    const word = state.list[position];
    const current = position === state.index;
    const span = document.createElement("span");
    span.className = "typing-word";
    if (position < state.index) span.classList.add(state.results[position] ? "is-right" : "is-wrong");
    const extra = current && state.typed.length > word.length ? state.typed.slice(word.length) : "";
    [...(word + extra)].forEach((character, i) => {
      const letter = document.createElement("span");
      letter.textContent = character;
      if (current && i < state.typed.length) letter.className = i < word.length && state.typed[i] === character ? "is-typed" : "is-miss";
      if (current && i === state.typed.length) letter.classList.add("is-caret");
      span.append(letter);
    });
    if (current && state.typed.length >= word.length + extra.length) span.classList.add("caret-end");
    return span;
  }
  function paintWords(box, start) {
    const nodes = [];
    for (let position = start; position < Math.min(state.list.length, start + WINDOW); position++) nodes.push(buildWord(position));
    box.replaceChildren(...nodes);
    return nodes;
  }
  function renderWords() {
    const box = $("#typingWords");
    state.top = Math.min(state.top || 0, state.index);
    let nodes = paintWords(box, state.top);
    const current = nodes[state.index - state.top];
    // The current word has wrapped onto a lower line: make that line the top line.
    if (current && current.offsetTop - nodes[0].offsetTop > 2) {
      const lineTop = current.offsetTop;
      const first = nodes.findIndex((node) => Math.abs(node.offsetTop - lineTop) <= 2);
      if (first > 0) {
        state.top += first;
        nodes = paintWords(box, state.top);
      }
    }
    // Keep only LINES lines on the paper.
    let lines = 1;
    let lastTop = nodes[0] ? nodes[0].offsetTop : 0;
    nodes.forEach((node) => {
      if (node.offsetTop - lastTop > 2) { lines += 1; lastTop = node.offsetTop; }
      if (lines > LINES) node.remove();
    });
  }
  function renderStats() {
    $("#typingTime").textContent = Math.max(0, Math.ceil(length - state.elapsed));
    $("#typingWpm").textContent = wpm();
    $("#typingAcc").textContent = accuracy();
  }
  function reset(focus = true) {
    clearInterval(timer);
    state = fresh();
    keyHeard = false;
    $("#typingStage").hidden = false;
    $("#typingResult").hidden = true;
    const input = $("#typingInput");
    input.value = "";
    input.disabled = false;
    renderWords();
    renderStats();
    if (focus) input.focus({ preventScroll: true });
  }
  function finish() {
    if (state.over) return;
    clearInterval(timer);
    const raw = state.started ? (performance.now() - state.started) / 1000 : 0;
    state.elapsed = Math.min(length, raw);
    // A last word that is fully correct counts even though no space followed it.
    const last = target();
    if (last && state.typed === last) {
      state.results.push(true);
      state.good += last.length;
      state.index += 1;
      state.typed = "";
    }
    state.over = true;
    const score = wpm();
    const best = readBest();
    const isBest = score > best && score > 0;
    if (isBest) saveBest(score);
    $("#typingBest").textContent = Math.max(best, score);
    $("#slipLabel").textContent = T("resultSlip", { n: length });
    $("#slipWpm").textContent = score;
    $("#slipAcc").textContent = `${accuracy()}%`;
    $("#slipWords").textContent = state.results.filter(Boolean).length;
    $("#slipWeak").textContent = Object.keys(state.miss).sort((a, b) => state.miss[b] - state.miss[a]).slice(0, 4).join("  ") || T("none");
    $("#slipBest").hidden = !isBest;
    showRank(score);
    const goal = LEVELS[level - 1];
    const passed = state.keys > 0 && score >= goal.speed && accuracy() >= goal.accuracy;
    if (passed && level === unlocked && unlocked < LEVELS.length) {
      unlocked += 1;
      try { localStorage.setItem(LEVEL_STORE, String(unlocked)); } catch { /* storage unavailable */ }
    }
    $("#slipLevel").textContent = passed ? T(level === LEVELS.length ? "allPassed" : "levelPassed") : T("levelFailed", { w: goal.speed, a: goal.accuracy });
    $("#typingNext").hidden = !passed || level === LEVELS.length;
    showLevels();
    $("#typingInput").disabled = true;
    $("#typingStage").hidden = true;
    $("#typingResult").hidden = false;
    $($("#typingNext").hidden ? "#typingAgain" : "#typingNext").focus();
  }
  function tick() {
    state.elapsed = (performance.now() - state.started) / 1000;
    if (state.elapsed >= length) finish();
    else renderStats();
  }
  function start() {
    state.started = Math.max(performance.now(), 1);
    timer = setInterval(tick, 100);
  }
  // Count only keystrokes that are new compared with what was already typed for this word.
  // Backspacing adds nothing; retyping after a deletion counts as a fresh keystroke.
  function countKeys(value) {
    const expected = target();
    for (let i = prefixLength(state.typed, value); i < value.length; i++) {
      state.keys += 1;
      if (value[i] !== expected[i]) {
        state.wrong += 1;
        noteMiss(expected[i]);
      }
    }
  }
  function commitWord(word) {
    const expected = target();
    countKeys(word);
    // The space is a keystroke too; it is a miss if the word was left unfinished.
    state.keys += 1;
    if (word.length < expected.length) {
      state.wrong += 1;
      noteMiss(expected[word.length]);
    }
    const correct = word === expected;
    state.results.push(correct);
    if (correct) state.good += expected.length + 1;
    state.index += 1;
    state.typed = "";
  }
  function onInput(raw) {
    if (state.over) return;
    // Input that arrives after time is up must not be scored.
    if (state.started && (performance.now() - state.started) / 1000 >= length) { finish(); return; }
    const input = $("#typingInput");
    // Phones may swap in curly quotes or long dashes; count them as the plain keys.
    const value = raw.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-");
    if (!state.started && value.trim()) start();
    // Handles one key at a time as well as fast typing, autocorrect and a burst of several words.
    const parts = value.split(/\s/);
    let rest = parts.pop();
    for (const word of parts) {
      if (!word) continue;
      commitWord(word);
      if (state.index >= state.list.length) { finish(); return; }
    }
    // A word may not run on without limit.
    const limit = target().length + 8;
    const trimmed = rest.length > limit;
    if (trimmed) rest = rest.slice(0, limit);
    if (parts.length || trimmed) input.value = rest;
    countKeys(rest);
    state.typed = rest;
    renderWords();
    renderStats();
  }
  // Plays the sound for a physical key press. Phone keyboards that report no real key are handled in the input event.
  function keySound(event) {
    if (soundMode === "off" || state.over || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const key = event.key;
    let kind;
    if (key === "Backspace") kind = "back";
    else if (key === " ") kind = "space";
    else if (key && key.length === 1) kind = "key";
    else return;
    keyHeard = true;
    playKey(kind);
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("#typingBest").textContent = readBest();
    document.querySelectorAll("[data-length]").forEach((chip) => chip.addEventListener("click", () => {
      length = Number(chip.dataset.length) || 60;
      document.querySelectorAll("[data-length]").forEach((item) => item.setAttribute("aria-pressed", String(item === chip)));
      reset();
    }));
    const choose = (number) => { level = Math.min(unlocked, Math.max(1, number)); showLevels(); reset(); };
    document.querySelectorAll("[data-level]").forEach((chip) => chip.addEventListener("click", () => choose(Number(chip.dataset.level))));
    $("#typingNext").addEventListener("click", () => choose(level + 1));
    const locale = $("#localeSelector");
    if (locale) locale.addEventListener("change", () => setTimeout(showLevels, 0));
    showLevels();
    const input = $("#typingInput");

    // Sound dropdown: uses the #typingSound chip if the page has one, otherwise adds one under the level chips.
    let soundButton = $("#typingSound");
    if (!soundButton) {
      soundButton = document.createElement("button");
      soundButton.id = "typingSound";
      soundButton.type = "button";
      soundButton.className = "tool-chip";
      const row = document.createElement("div");
      row.className = "tool-chips";
      row.append(soundButton);
      const goal = $("#typingGoal");
      if (goal && goal.parentNode) goal.parentNode.insertBefore(row, goal);
    }
    buildSoundMenu(soundButton, input);
    showSound();
    // Decode the chosen sound now so the very first key press already has its click.
    loadSet(soundMode);

    // Keep phone keyboards from rewriting or capitalising what is typed.
    [["autocomplete", "off"], ["autocapitalize", "off"], ["autocorrect", "off"], ["spellcheck", "false"]].forEach(([name, value]) => input.setAttribute(name, value));
    input.addEventListener("input", () => {
      if (!keyHeard && soundMode !== "off" && !state.over) playKey("key");
      keyHeard = false;
      onInput(input.value);
    });
    input.addEventListener("paste", (event) => event.preventDefault());
    input.addEventListener("drop", (event) => event.preventDefault());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") reset();
      else keySound(event);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "F2") { event.preventDefault(); cycleSound(); }
      if (event.key === "Escape" && state.over) reset();
    });
    $("#typingRestart").addEventListener("click", () => reset());
    $("#typingAgain").addEventListener("click", () => reset());
    $("#typingWords").addEventListener("click", () => input.focus());
    reset(false);
    const remeasure = () => { if (state && !state.over) renderWords(); };
    window.addEventListener("resize", remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  });

  // Recorded key sounds. Each set is one small MP3 (base64) holding several clips.
  // clips: [start seconds, length seconds]; deep: the heavier clips used for the space bar.
  const SOUND_SETS = {
    mechanical: {
      clips: [[0.05, 0.25], [0.36, 0.25], [0.67, 0.25], [0.98, 0.25], [1.29, 0.25], [1.6, 0.25], [1.91, 0.25], [2.22, 0.25], [2.53, 0.25], [2.84, 0.25]],
      deep: [8, 9],
      data: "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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//s4xJ4DwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//s4xJ4DwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV",
    },
    mechanicalTwo: {
      clips: [[0.05, 0.15], [0.26, 0.139], [0.459, 0.141], [0.66, 0.15], [0.87, 0.15], [1.08, 0.15], [1.29, 0.15], [1.4999, 0.15], [1.7099, 0.15], [1.9199, 0.15], [2.1299, 0.128], [2.3179, 0.15]],
      deep: [1, 7],
      data: "SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//s4wAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAABIAAA9mAAHCg4OERUYGBwfHyMmKiotMTE0ODs7P0JGRklNTVBUV1dbXl5iZWlpbHBwc3d6en6BhYWIjIyPk5aWmp2doaSoqKuvr7K2ubm9wMTEx8vLztLV1dnc3ODj5+fq7u7x9fj4/P8AAAAATGF2YzYwLjMxAAAAAAAAAAAAAAAAJAXCAAAAAAAAPZgX+BHSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//s4xAADwAABpAAAACAAADSAAAAEABJJJI9n/QTT/5mb//zY8bm5mb//+Qy4gULEgPX///GDC9j2GAHAPBM8Pcp////43lAlw55OJQmDkYOSHoGwCMf////+N4mAJAJuMsc6TTA0IBupmZqamZeHZmVVkrcSYAJAAYU47S39VRfGWONvCB4dfQlPDzHW4PsHyjGAhwEkKUAYBVDjCaD0CmxFBZhIEwMiOUQdIvGRlEECEL45QvSGEVHOFyLUYmBFSkLkFAC4Bc400yOOl86XC+RYdLuY67ET//s4xGGAAAABpBQAACFPMysXANAAOm6aSBFyBkMPEWOpHScLrnFdbK1G7JpoLdNOktBB6lyiUimUf/W3/+ShTMzxs+sSH66hYqmJTMTMgAAgQENgFKFWRZ+MYYtVY/NO7XiIyW5GZroToAVykUDMqANkcwuiKLhmNpRODClYLaIgyMDMkWSSccxCGk4HQF9M0l5jF0VmJmZCNCejMSxJD2MR6rWY99N91uIEF1ExMiRWNRdHsZqUlspT2dJf1G49UTrmxio6ZFrj43+10K7+doSgIocZURUT//s4xJkAFBlDffmIgBJ6MOt7MNABRF0nrfz7Kq//ZSBmyBUyVqpWQRFQDOUFJkImWSpYlkWtNEKYLg8Y2phzJ0NOxtMPgZdPQoOLHVNdtZ7OWN6SIJnNsb6KvKzP7X/Vf20Xxf/xNXr0tV1xF3fqrbX//9xf6ji59rjOBV6TMa4TP/phpqhBWSEITAAAc6M9y49Ao0qRNSThObAis1h2HIIjkqxkLMlXMCxtQNuh8Eo7VclRUzoKkxJNM9XUf1F/VfMrFVV3NVc4ypjb4/ma/n/j/k6Kq45e//s4xFqADFk5T9yUAAGvJ+j6koAA6itbSyThhZl0K+NcYRDUuCB0VSijtWAgwTVmeomJpDFCNkSp1tptOSABIoUvoSnKFjVrqhx7RA+wXYQcXEkacxBDl4cna40eBnGoMnYbkQcCYYFmNhQyesHCx1CMbryY6fJzln3ymtRLDBQeZLsKN3bccL1Xzr0c5z7DNN2PWKJo3fdf+33XqbTSGk7udsc7X7rdaencraejZatT7flpmCE65xmOmrsr8zMzMzMk5i1vvL7XKv6YYpH0rMRFTM28Q6s7//s4xFSAFBVrUfj2AApurar/HsAAvCWm0yDGgAUT5TxIjW/uzRouGAwoa0mRF1glGgHjhAHUBpsQVuCQtdRqBHbdXkQ+9xMPz619YOhY788vEq1JnLBwAysSyi5QY1rPZLVM68z3rFzhgfDo2PhXVnXbba9n7PfPUpaffj6979r7ZLHdTMzOzO1y5i1N/mZmc/Z0CcB86fml1h/k9SZmT7JaXTVboCbm1UKMAEAAAMDJ/YqmWGlNMcOEHJkiUb+HYcigLs9i//LieZCK97A//DeMhDy/l+PA//s4xBeAEKVdPRjXgAlBlE+DhmAA3S4mjBZW7//95AYEsq25DkNgvVbbMHD7///9bQ9CGVq29xGU14MWF8W+f////+8TqDcnUPEr45Wc0n0J9LnFv62y9x//////1SbdaRdQL+0Wu9f98X5VXZm6GAgIwoCJwxEiRw4kk5Gt//9UxIlpEJRw4FAITAMAiTgpJKvM41c5LZIz6NIo4cSSc0GniVx7/+JToNPEwdWdLKeJXFQVLB0q/w6sNKWYAwAAcgIzcbkuP6/oWifXPjnETd9ziJ1//+dQ//s4xA4DwAABpAAAACAAADSAAAAEq78KoVd9EoATgb6JQiV3NE0Ku+if/6F/////XPc9EL//9z3NESu+78RP03c4iVCcO8AQIjvAAWQaAcwcwcwc/1+PwOBwAN4ZiLzCBCbHoFemGFAsno8MFl8gDp/KhOG4uS1T/FTJgcA4x0ClL/2saOI8F+IBgFFwHABAgBRgNH/7WNKHAUFgZkSDQIBYABkgAhUGx8AUGGCgGAH///wtAFFEfiwhkcWMGxsNcAoIAzhAICYGdAgbMf/7KV//8AwkAocA//s4xG+ACkly4xQRgAqALvF/FUJCKcA23GUHPJ4qjMjHEIHGCzxS+tWd7LpiRV0QBBA9bnwV7PB1eC9tldJKK9et1Y6/S0h55iCsRNKB6eAGDQa5M7DTDnfUybdiLq0MEONMu7S36splsBS6ZnZ2DSUB0S26zolGB0qPQp6jxUYeLf/+S8DoJsqa6uoYjE1HJGcOANphQ4/nWzubmUXdUTLo3HwJ2NbTSLqTxmFqiPbqU+8NVBQuHhOswFxyC5omDYED5B6dJQc8IsWZYZlm37EAcziEFSyD//s4xFeADAhtbfz8AAFckOw8swx4w1D/81mSZgCKVu1aRSSSZUHoeKCboFoDAUhNIJaUtFqOLhb21DWjJMnKl+DJdF0EjZKRgqPmW6WTd9bNqy3162VqOyMV2MrUTu9IU5/9rXigAW8IjRYibf38liIDgsLi8M7GAgeTUZ2BwULRya5Oz6C009pW5qDGfXbiNz4gDEI1hRUodxeFI1EGkiVfIZkZO6vwd1nRSL9sr0Vmc910cPffOxrP7+1XVkKR2sOwRxaJv/E/auoGOHZRISVkDPw0p5Qa//s4xF0ACszvXaSYSdFXp6o4YYqQj014C1lgURIBJp5M0iXHdHVTrmw1VO16bsWf0Tc00/9o1n1F5+oHh7A4PVEaAeChB0QIvjwq2lt1zq1XCpAMX6eWN3capQbG/JmgQgEIAAAIAIeKAAKAIOp8lwS9DBHC+J8CtY1ABfCXP5XFiLwLinYH/FvFCl1idPOVP/wMg7z7OhPyKY0jSgq2L//+zn8hCmY8KhC4L2tt4tb///9QMUdKOmFWJXDdCrqF/a1oX////7iczbCzEcVpFv0SxPs1x/bG//s4xGgACtSPT9STAAJOrOk7GvABXv9f//////0mXRgOaLWk0s233l/9ZK6hZFaqID+rKFEwwEZQtpmZnLe0Sidc5Ek9aMnbPSytrWhyIIiuEoGw7F0ET45PaHRku9k6JRlGcmJ7AZLXfEs9/rBUsHRK///4iPAqMDn/DSjy6mABjclAjGOAFCrvogABmEAACgYGLZDzwBAyP4AHgBgfm0AZh7g88Ad/9efAcH5v/45kc8AwcH8Efg6fPxHX///ro/giAA/Ho8Hg8HY4HA4HAA/zzaY3cfCb//s4xFQDyciSqDwmAAAAADSAAAAEApjppbjwFgWVT43MJB+l0/CWATLi2MgvNf/jIcH40Qz///ae6Gk6nv///89TzyMnY8nYoLAUn/3X//6EgPh8uA+nL7suYY32mmY46rSJGixa9x6oZHQNNQIeVIBHqpgVWq77IpQMGJebTCsaxmZmAQEJiJRZ6H9QNAzWdqpLCYLA08SkRq1BV09/PLBUOlQVO//xFBoO1XLdUWmkkkBR7PIRGbqylHA/0nM0FWSHosRHaOLBYch6qLTZDzZ0mn0Ojtd6//s4xI4DgAABpAAAACEPCRrKgjAB6p9WGFipp8WJCrmvXOzMbE4sGUtKiUbJEC27/XVHC4TLBUA//rBwMRAATxRMw6mJoQpalx7CAeFUMMe5JQsQ5s3fwsLKi3LPiq2y++3u3doEDIiExaEif2iBgyTNmgQch4xJ9qACtYOOGBO06ip2l/8mLxYeJTaHG51KP4dlUunQ2hR4mDExIBsAsGSID7g9RhKmd1kxPaJjQHi0VzwlAehOhJUPvtUrmIzBJvSRYCSFEiSRKqef93+kToGEQid1Fgae//s4xM2ACtlfk7h1ABFRkG4/kjAAhysKBU822NfP7S9n1LFw1UEg4XdbQHbdSQ2rhj1HA0RYqh0qrFEZQlVg6Z1CRhpoRKJgiurmUaUeZxIQERrCKGR1ZhpWOp7z2QfKUfQh0cm2R2stmu95mVdyuZ+6Iyf0f6W9lnfEQ7LUXUMKDU68SuRR8v1VAgSTAAKQw5ItmSK3zcEnUdywiHp5I/kEyuSEthLv+hjGhRql1P4vrdj2yaKsP9CTiQgdopKqLcLcT//OfUkitTDMeceqrUZ0lgL6hArx//s4xNkACuSFXaSZBZFaEGr8kw2oyjpgxYXxC8KyBguzgNxKmghCpRROTJgQUNE1URzVfYtbNfWuDZY0ug25i320+lIwF0OU7h9MK4jLzK5D0nSz59cf2w+jQo1fH9KZYLwJoFv//2aHHgHrCmV0F7F4l2AABSQAEdL/1/1XjcY//+Mx/9LjdXqqvs39VdhRBhRqpBgIgICaqQYCWM3S+qq/1dVUv/+quzbMdXYUQYCFHhK6WeCo8FXCI8DT5ae/LExBTUUzLjEwMKqqqqqqqqqqqqqqqqqq//s4xOOACtSBTcOwxcF7J2hyklAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqrUwkwtN3OckyXEeCi/3HmE0lHv/5yHLCWLqqr///8OWbcyiIpYXQ////jF7OSxZ3CIVmGhMYgARikagYXA0D/////9mG77jxufdyShcEqDKKAYdpUMEVOYQCH//////v2pYz9a6w6g8jL5yKWGJAQZnOplMtgYpBYR//s4xOoAFZVxLLjXgAE1JRvngDAAmQSKZVAZiAcGFglAn////////uPWsV3/l8oZQ6gODjtyhdBgQJGEhsY4CBmUrmMxCGC8DCQUCAKMpiwQGpEQQCE51CP//////////9/H4fyMWGaPvF5fr88+//mxDIBASZYGhQFWGhYGiEAjwXMKB4wkDAwGGDAgYWCwYEK2ii222222ySRJAoBADNYd4O//b/UOQC4pBhID8FoQNuiOAMwIi5RAKsMvhgwRQpB+JDh3jsF6AGAAGBOwxMGAhih+YggF//s4xJ4DwAABpAAAACAAADSAAAAEvwesPs4QAVISwOuLKEIgaiCIyPIsIVJIrC5SaKQ9ESLpFTghMmMuT5ESSGQFRDBZaZAu0DYmUkywTxDTxwxYojmHCmZOgmWjdaqlrZVdSv6Sy6jq/3v01XbTdFH1+r///zzt77/ggAFgIuSMAKAEAby/H4XdGzOoS6VpNX6VZUQX84ySHNsAObAqsXCMHJOHwosvdCtqieXKFw5luqktQomrvMN8egfMBLKHsH1Grdk8vWMUy7ja8lGK26g5btDWLcvs//s4xP+AAAABpBQAACPXMydDG8AA9fc6//zGxxWx6/N0hnazWbW/svfP+kzN7v4y45CidZetCmuVjM6s3j2T9ZmszMzMXt/P53zM5MzJJQjk6bmPkqr0AAAnB65tVH+oL+C+m5EgBSqEhhKMRWUNSTLPNqyV9wxz1reyjNJGYQ1nT/xCZmJl1Z2ktRlnMbdpltC+sitV5Vfgm3nVw5WaVfh6zduUO62GXyrVnP+d1j+XZTqnk3dzudzmst/Vwxyxucz/Wu9z3lXpdU1/Pe861XGU8r/hWz1///s4xOYAFSWBf7j5ABqBsatzHsAAe3uX7WWtf3Peu4435zCLc1/7rJUN/BQFU+5z//KW7/y6TSyW2SRuNqSABh5mMDm6iNrx7ROhgCetyfKtzBPDKgsh1oAgo2m9PvGM9oyqskIVI94s6WiaMlSOpIsRPxIzE/niqeOxx97eazvGLyRK4vJB+mtPv5IWr2pe1N7rn/Wdf6zv+k0bdK2Z7T51rO96xT4ga3bO87zneN7jYp8x9/Hj09540u8//GP/v/4j4/9ta//1/4TqJdQwiPEVh4qbqnmW//s4xKKAE+FLULj8AAp9sK23HvADl4mY3/329u24AX3zzp7qdE10epzhmixqVHwVMuR63h1YhlhM4T9OLiFaKkC1goMxVcuVYLDFV8VabXBzZJY0RkiPZmF3408kVRq1Cqv5G1PbpXd/6OMKFSniYzLND88Jibfr//X1/NNn6h+lryP3BWyXhZamBC1QyY+Mf/7xvFvfF/8V9d4im2eCthfW72eySbieOvt5R4UaNFSs1U/RB00HYXCkkhUA3G1LsEHIpB0v3NPOWVWz6Sy2LIukjBeK5HqR//s4xGSAFBlXh/j3gBJhsGoDDvAAUMceAeg8mV4hSrbEuqJ1A/tSJW8eRshMxlrpzxNF9X3e+9HjhDj+tHN5rLjVhmxHevom92e6xCxbcdkrP472TqC91IyKVSWlbvej5qVUXdN6rB+oVbPdVv9Z9Pm+N//9cSZvjwn2PCrr//UGEmDzTKoACAAAAdwuVFsuEGo4FA4GwkoE1k4BiyUitg2wDRQAEjk/AECJUAMYNHpOj4WFAOOFvAgiASYHDRak5j+F0hPwCxw9IXELsZ4WOpa1LU/+AYkZ//s4xCkAEvldJLlJgBAAADSDgAAE8MsmouYgQsoqj0YmK0THWk6P/jKibg9IagW/CPi4LiKIz4totQy1jJSSq0UUVf/46A6YnSDDOmAoItl5MkSwbl3mQWwmMqAAAAAyOucREoAm76JUTdz4jmiJQ7wDFmIAwsMF3oUCEHxwPqky59QIHAQ/BA4GBOOBAocE7/8Hz4frD5c/rOCc+QKOlHAh/h8o4HwdwhwhGc2lXkvV6tRYAyAPdOc9ZPb4H12G7JjMBlyfugAXgA9gaqOEvGUnzhoJqPxN//s4xD6DwAABpAAAACAAADSAAAAECb1LWeKhmbuhQJgnBlBchEDheWyKKbodBEZcZsnxzBzCoXyLpJJLRRUpNNBBDUzuQcvl8ujnlcZQWQOBXqSWyPb9SBoLnFzkTFyEENKbi5CILDElT1t1omKX//xchEBKZE30C+m6CDd0lGzyOqoLrOtzUzICLcA8AAQboOINQJlZ1BBcAhiFCoAeCwDWSjZyIejIqxyoY5uqKZarOan+05THJTlR/qxyzUmo7Ijt9XNR6b/+3X7uzm///U01HMQuYVig//s4xKAACXhO6zQxgAJ6MK//FyICqREAIAAqgR5Mw2pIlG1lFCcyEcVOckHhGOqaEWqmahr2esWWDqStr5lrlYtYmir+/+VDygw4hXrP0I1z7OKn5TJr/p0erOMzddlEHQLDJl30/w3VElEQAAFqR+c6LeP28ddtbr8gIgFxp6jkoZjlqkFSBE1JNjXMT8recpEurT5GNXZlNs5pTeMuuqGS7bF9WdGnd7u3v61pfo54h1GFBgxAgHXf53yIVlsRAX7PQJQ/smGilMKitE9CMFrcMiFY31xG//s4xIwACo09bfw1AAlPKSp4gI+QR1pOV+qsWOd6poTdoZ675ib1Vlue/+Pk9++36q+/ROPT1lJqb63nPts6zOJuv/X1qP36jtpKZMP0DDVtNuSt1y2TSxxFkoAABzlWse/h02mclFQYNEXV5EEEZRKvXrDoay+w+cEiy5JDUn+nOFaCrq8Xlh3aVw5VXk9e/Q/cfbu2fzSflo5UPdN5xZTL3y0z1Zzq5tdnZii3X85hyNyX7zMzN/1p3jK2fM5M/z/u1+Z6Zb1tP8t/++QQC23S222Sy1sO//s4xJkASnVDSYMMU0FYp2iukoABBoAB3X0vl4AWTEkFmJJhcx3CfpS+E1C7OYGKKothlCDF1FioT5S6h8E1D4PQeZIHDMdpeRRUo2WgkbEsizl2TTUlUtbpUvzQumBskkdLxIkh3//8okI8Xa0loTRTGTqUj1aSP/82JqZdOKB71kMapS/yhQEBsFAIThwMAgERyqqqqpmZnGJEpyiRJKyIBSciRnGOJT+84xIlLVW/tXaqqqOJS1USSqq/rf/////RIlPo4kNxxFQgoJBeBX4u/poKKkxB//s4xKWAD6k5Tbi2AAHeqGw3GtACTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqrwt4X/x6BbPCogD/4NqA2Ofl0AoIJ8/0x9h85J//ijCcBmxAQWSHL//+DaYDAMgAGBAg2LMgUHii///4Nj4bYHoB0gARgEwYCg8DLiRFxwf//934BwcZYR4KmG7AYDg1GgaEuIcBkT4GnMh5wN+R/////8AgMKiAsI//s4xIyDynj1CBwjAAgAADSAAAAEAYMA3eBhhQOAg2NiRg2DxRwM+TC0oLKAAABdgMJoMBgMBgMAAP/+KEn0/dNXVoOgy6X1M603//HPIOVxmBzCcL4y///lcmxlxxiyBzCcEpigxx///5fJ83Nx0DICyyfNxlAy4I8Jr/60v/4rQdgarInNyYIgpaZOFw0qJ2iIUQACEAAIPYRkUi+tgnUVKq0hgmPJBuDgqUOpCTxQsokpjHrotJqniSBrDk51the2SE+Y+5+tbtOr7q4S++5/5/rrnnnr//s4xJ4DwAABpAAAACAAADSCgAAEbT77/nVv9v/46txrdDUvofE7Bj/mE6zRdBNpvVRLGIDJI0gxOjZYTT5Wtfn7avrW1iFMDAVFHNmUu0bBTYNRhSATOjZQIzOdDwzaw/9I9RllX+HdmBiQWbNNfjSHwwZEzfkSqX/2kf/5+Xt3OAR6aQgiHf/OlXAIXVVyWK/SuS3pQpIkABIAC/XbM8rf73r6Rz8Y65cICyDQeBDKhsnPbSeE4SrwttH5JAwMRc1h2af0dvcMxwHweyuT1sqVOuxWreCN//s4xP+AEhGZGBjaAAGLKrG3AwAC5DXpFBhTD8GjzC5h5GVy9A9k7BXuuFA0AEHxpl8wJBYKztF2Y9rR1HX5vMz835UB9c40sijWdVszL65r961ZvhTCUydYitFWDumey8zIfiQGRIHSzlKbdyY5mbNMmKGrdt22ahMSZLKiTSRCSAG8y4a67bIMXLGcgQwmamSJRAjgPh0hQuZgGDwRgxEIEVZy5PNz9kg4oftxs9AB4sTGnzQfiMi+JN0HsXII1OHGEg4VIPLLYawa8Hr+ak+xloEw3QYg//s4xOcADFU/VfyUAAF7Jiq+mDAAsfOmsoomtcXw6I5Pvz/VsZBocXlu2eLiaj////zQ0P3T76//9FZ5U8c8tPB1CZzYAUEkpJZAPwqhMFBWAVP5NUaEh4PHAVnDxnpDxpSlylKxSlM5pSkcqtMY1DFK0pVKX/lKhpjUb9SmVtkosqWW/Z1K3UiytvqnvVnT+tB77NGvOmyS8ASAAcOTCvdIl2VnkSLWUniks/RoCiGGqGHakBOgEDJYzYYCORmY1L5ZS7xS6pfsakperHdgwNDg6dDTFHhh//s4xOeAFS2FUbj2AAo9rC53HrAC4NlQVO9bol7FBUBDzp0kyeLfWkxJO1gAAhy+YJCTXrIqhUWEhqgGRGZd+WFhYi7USNCvxdP2oZscsVMjBfraaCuVZ+L//izHfi1MQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//s4xKyACvlHY/xigClDmCbgFI1gVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUAAQCCQSCQSAQCBwCAD/3P8Rw3pqJwnugnMzouP25EycW/9O+RorcTmLnD4xY///E6FRMfYZHE5hZADYM///w3wAECBgwYW9haAFoggABgQYGHFgMD////7AY4IDY4I8ACBgYcaAcXAGEByhBCAChwbHwNoi/////8//s4xLkDxrwBE6CEZMAAADSAAAAEDMEgCjAGpKgSBnxQZLk4Hrl4ggWjhisR+DxEQyqzaIkAAf0yLEyiBtembJDobORWI4rptIL0gVYs9GRcLurnXwgMZisdeECopp0pfxpmkppLFu13GU1aWI9uMMUgYJgFvqSE3EgmAooDX///50SgqCvwaDoIepcjAARCTPyHnMzwdsSt13p116yNMJUaYCQ/RZaqU9subU/72OtWQzlMZ0QMdgJitsY3IYUUgp7ddVYpisZdt8UQ7NS2csi3tY17dNDW//s4xJ4DwAABpAAAACAAADSCgAAE7k6fMjizY0wamwRb/8cCqzSy19IDJVDJhD7P5ezjFHquLru1e7YHj1u3vJy8dLv66lqe3cYVvEOUM4pstdmPKp3I6h9UKJrRjuR3gYU6MH701WktK5LaWJj7p3eX7IlVRVlKRyhTO5ncpWshpW6VRPv/WgEKQKq9UutjIMpctBnVBVxrXwM6E4Ol2NqrVRpCDrmeEqXaahKouRlRohlv/OlWZZbRpTvp0mtxPzfLsiXzfFFi9g3CMgFA4Ow/YwXGGBET//s4xP+AEjWZa7h6ABFtDW7/k4ACvB8o72wucB8QGDh8kwYJ+XKLe1HxeHd5iUQgBBNDCI1pwshoACW8Cm3vvFJ5lvO86zcFsQQCbEY24ggmwStbpFJIq34fpIjLZ5qQ1WQst5YzeoxsThPqPu6cVjIn49IiqT8CPJWPTd93kV6vVbJLZiNBvSEfW6Uh6+d/Fa/LehquQhSMqFoxOMEmIf+/WLm+Nar/80/rPmO9j0tVnZXNWFj+rYzXG9fLbBzfevr/6///52EsUyUZ4cZ5P/r//wFdqusI//s4xOqAC/0xV8ewR8GbMalwwYrhiYVSEjSbjSY/ErNwwhM+MSFAKpSlJGTQmKeSVa1a1VP//ammcbZkjj/zla8vMz/+9VVVu/tVPOf5Jp0WiaInh2WEQ7BoGga/5LiY9fu1YlDVX6ggmuW+Zy3W85cJSOIQkRknH0JieaCMPK9xsstXodE6kJ6mJwqqoZ1+qoVpVlLiqTa+v1V6paxlLJoZfGrlb/Kxs11poZH/83UK/Ek/5bzZcb8UTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xOiADBDxT3RkAAKyMCw/HvABAQYFlIyayWKwUMDBAgceWAwUqORq1WWKwUEDBgnQy/1RUBAyHZyp9UVFX//0RU6KiL//oqot/+qKiKiyyyORkdihQUQtVXSZ2mowzfxY5CZn7Alq0hhUQwAwHrmdtfn5Q/j+P5OV4xDks5Xjcbn5Q5cXmH8lkTa2480w9r8XqRiMSykpI3buQw/j+Q5Yrv5OSt/5+INYa5ZdiKXY3blDsPxNs4dyq/7/25RORNiD8R9rbX4vMSybZw1yKTbW1TpjsveB//s4xMOACni5c/yTADFIpCVEwYrZFdt2QJiMkZmXDQXeIsugvDy5FBGWUVPlDb/v/F6BrCpF0SZ/KVrbjt0LUGQgQBbZoUaAL8UrLZlt0U1jsTXRIHDS/RXU3ces1hU7L5plC7GuRTGVw5OV43L7kMP5YqWN9qQw7EUm2cOJRSt23fh+Xtj6R1V2aCZwaBZg1GgjDQkIA3Ql4abxkiacV/Mx/qsV0C1hkOuMdZzbgRFZMLOLcGiyYeXQu0RyQ9HKiJPTJ/pdQMSEQxiEoenUqEI1D3ZsdXXC//s4xMMDyUFIwkGIeQgAADSAAAAEEIYqMqxkLeXNC4laGgWx/fG6XrH826LDHHZ4cdUGmq36xq0CjBifWvSltdnkia37MmlZNHe+fNKXbHjgaZzuZNPv/7/1/aCZbzdNRP7RPTO/+BqIA48Zhv2dOaZG9ngf+LB+6Im7yIdWdVZWe7Xe3bf/gBME3PZEIs0S2lE1ocPkTkjARonwgEqkKAfOj0eIEEUYm5KPOKU82HaRDc8bGzGlB1AqBGJo2kkCEPLjJI+47V7rUNi57JJRiTqvYvfcSlK8//s4xP+BwAABpAAAACOqMV0WmYABNHa0dpKRQNvm9j5ZLebP1Vf+kkST5s2+OFL0XXv5OIJ6T1HSx9xdrtOS739HocbN/8yebE1dY807bGK3/dvcowfVeHqpZWVDVVVVstut1t2wAeN/HMnHSkTgB0HAQmymFNLeey80NywCcB+H4BzmxDghyBoGjcwI3RoRgRx5HaaNnOwTSgESh3niOuTTzJVLUaq7PNXyw8Wkn31SlGxxOaXQSJxUXHR9LjSZPpcqOfKW16MzKKLHOONszk04YWkpFLJW//s4xOuAFpGBe/j3kBKCsTH/HrADaot5SljP3f/8xQJpAGouD+a042bHf+eatN89x9f5wANGSHQgAAQCS6OcMwMIYxguzUQVdT0RChQEEHAWK4ICFkdSpLpcGW6wJNJS5WUr0/1mcz0MrGN9VbddtLEobX3lupUVLf/t0ZUFKJBEILoBH+9VlTmCp1V/7UoAEklkQSgGYUgaa6bOj5I1R7l4RONe5yEkgptDDKWbgSVB+AosVdD5wyhGNUpkZZOXl//DtJfJs4Rf20xhV6kNU83F7mSoBWDQ//s4xKIAFBF/g/mFgBlbJqq/kiAA9wnY07d/z6d6hR1hDAAAEEImjQTh+lP06ZqKqxYobbfYogWi6yQMp9PhcQi98vggOVFjZm71IgUWg3xhHnCpOxHqfnzOQ+RzwsCIYeMPJ0CIEx5lx/nT5iyEPsR2396j37bGe7/ITbIPcz+nmfHfP0tnaZ+p1VWJh0EhFlJgCDBoBucI/dq06+KQGjVkIqbB6nbYGSo5FYGeCoYPCICiJJ0q4Aw6MeGiwFDKgLCTzoluiIqoDOKjHrDVbtYz2Sqzp4Kn//s4xIeACqjhUaWYY8GwJ6n4wZn5V1U+rK6h7lLAECIo+kGaMC+v8eNWzLkRw0FUAGhkdktUkSZLUryrjTSuRIkp41fcKRtk5kf5vVqG9HaqIpBShqVj0i5EY8qSVi5lRKWJYUfqkTqv/6mLIAA8CwJAweFfAaB4GMy73AyGMgNGFDPoAdLUYGXHJ001AbgMgGskQAYl/mhmbgbNNIG1jUBkVigbNLf7ok+fQTAyE4wPd80DmpnA5rGwNtmMDBAU//2cDGIJAEBQWkAmFgMYBoS8DMhKAwUK//s4xIgACqhRVeYcaQE7F+TI9Ik6f/sn33AyWIQNODoDIaPA0KMwBgeBh0rgZpF4GRxWBhMNgYhAv//tQZ9Zu4GGRKBisPgiBYGaBABhsegYvBIGJhgBkIhAYqAQGPgsBgUXgYnAIGVzr//9k+3/wNOqcDP4rAzqOwagAckDIwiDYBcBFEYAoHAGCZ6yW7E5rJ5PFYDAYCgAB1SPSvx/JXi6ADclccauSWu93ipS/CAXL8fzzbssVYVRT/3h+s9AYlYRDZwV1S/u8P138cf/rQ2lsHBAQKAR//s4xJeDwAABpAAAACAAADSAAAAEoRPL3/////r/////hQJFSrX8X8AwAGEM8cxyxYvLfP1l3/1//////4OEcx/2joTA4A41zRPBxZyQHE8aQB1LY446yy//+7Kcv////////LSIKBAbj133npxr9HhGIYOQbDsijVMwIAAAAkgwfEQ8JGZJYmzXk06UikfqVoTDyTDKv5WJ7a9ZqOvXaZpaafLNIwlQPMwkBSyiJIOkiAiakX31pAriukqKiJXJM+qKMUBslag9+d98NGaqqSQQNqVEBiWA//s4xPkAAAABpBQAACOMMyLHK1AA3dRFCyeu0vMK1a4sGyCiWVM4Y+QJ8Yh45S8hztGduGZT2VTCvs0QcmiXNbdqN09326+6GNbbqxWelzb7Oh0VoUBIROh0Ku8d/LBoGjWEiDEROrQMZhAEAgnxBFCIIQkhpODB0DEMYkI4YIdJT8oPkbCEyBYRoyIATgu4IJBEHzDBAsH0KDAnPhkQHAfHE1Re25MDzn4fHLEiwuCAICAMF3/h+rtv/9c9ptNpbJXJLIAMr0rznNfqzZo4DTKKBwFL1VwU//s4xOkAFd1Tebj8gBFUDSu/ksAAtsWFmMTgWxHUQD91FEAIWXNdM922Au4sqFkIJwhEJ82RaYzTUau1UdFVA3wLUzvXpu/pf0muficWG1mgqeFX4+LS///dKYpEn1nTzWYEOV4/3/9f/GPq9P9/f+//1GyQkswu5NUh7iQtWrj5x/////qe+vf/////otqZm+BOWevU9XWSYgBIBtRAUsLzZy1ZopJ3ARGkKxqMseEgpEiFXIoKrc2rl4Jb3qfMkSKM/P++f12p5k0A148FQ0gTHoa3qesF//s4xMiACuExW+YMT2FaDao6jDAARcFQV4dEIKgrK/4NHTpUFXUbKhBtUUCrLIkABP1r1veCVEiy1EkjYSNR1wUJbTZnW2WWRxjc51HblHEiW/5QqCmipfi4oQVE8KyfCCuBX4u8b8LrEX8v/Xnf//F/8TfxhFRs2QUd5xr+EKjbpRr/+rqbIqEIyUI0B8lRXjJEVKNmWo4yiKqNuaVSg+NbkQQkMDQjIv5Ef8jKv/oiGmEj+IyaER2hGX///TsstQy8mCg0HJStH/yqmkxBTUUzLjEwMKqq//s4xNMAFB2Jc7mHgBlRkew/kmAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoAAEIEEcsMIADyAFHmZXIZl9wAIUB/xu+uQKAz/+xh7TXxSr///+awQ3MBAAwEBE4P/////CX64YFCJgMEGFgIZpG5QG5//////tzEspKsvi9c14rDPRALamUiQZWOhogjG41+alR///////288sOdwpMbZmEJmTze//s4xLmACsR1R6AIwGk5qR9AkI8hafXJqclmjkka6bxrwjGKBUY4IhlQVf////////bqWOasYb7apYvIjW6NM4l0ySGzSScNOHweMhoYxGUDAZoFx3mgnB2KLLc5fOf//////////+KS///m//XOfh/+bbdJqcbmayuZBGZiMBjw0MFgd1k12BpXmHAoYQCQcEKaiqqaiIRmRmWSuRNglJACH5A1l+HgitO9VM9EtiwNGlKEYCAqVGFA3x3AcbgBbJgUIXy+VGEpjrHssk0RAqrJUlxkxrC5//s4xJ4DwAABpAAAACAAADSAAAAEBajhfHOQMiuXlGIhILgWTp8uC4hkhskiTpEnLpqgbJpJFdBBzRMqOZJmCKJiXlmSLKU5ikkkXC2aLNEEHZNHSUkbf/1JIroPfWeM3L//VRWgRbUig/18tk4bMmz/+XUWiKuBEAFAJ0GBxEAPhOXOfMzygevgNQwdRQUmkEkrMaPav/f1XYCWfyG2kLzjX7OGmS62ERcfXY7Cw9GXPxIsEb1gpCav/QDhZiTqmhsVz343tSOIVUVmmFICFVEMisBFA/Vh//s4xP+AAAABpBQAACPXMybnIcAAHGgFFaSsAiA9EzBq3cyP5R0ao1eVLJexnUaqR5X0ZMs/3qTLnL+ef2fOQvzymjIZuZ68T8z8s85moMnaxTHxQNAE4j/k4XsGhUpWZuVMUaRRJg9hM/uOlkFlmMPDRSmgIFPYeOxyLreZU4+6x3h06fkzZU26WVbot7l3bq1/d9dT1pM8qhczPvZtHpaZVW99hJWFxP7bfO2G30qbb7eOSONpUauOBXi5hG23sJogQGSM0gYUYVHIpxxwItWd1F5iFHyl//s4xOYAFLGBhfmJgBFSnmu/ljAAVkuDYqOBOssEKRVZJXhgz6ObVu+vXM76shspSs3/9mL/l65W0zGdHr////+UaLp0//Qg0wwQQAAq0uu/rX/a3cqReblTKhhE0o9ZlkMB8MzbNCY2cWtSs0WJmDpnXCohEuPZXwnOC/30+j7T2iPZFE1Xp8ev3fEXenNrdqxWQlExMKhe2t6Zx/umrw4NJXrkdDY9YKybbX2ayWte/9fr61v9HMK3h5eVsqyvmRkq9ewda+LfUKuf///////0/CaVZWHH//s4xMoACuk/U8UUYgFFpys8kYmw/zv01/7wdW/8LRUQAAAAAjUFo5HBspiZYvwMquI0PhxAMDOmB0iUcA5CBiBYDQkRkUie4ssbAASYDBBDrkBFq8DZOwNTGAo5AoJACMhMcRYdJDCiTpz8P8AwKAwgELOhvoviWD5pdIdpJJ/4lpExgCFhljpJiyiNDuIos+YrRV/5gTwhUhwvRYSdMjcmieIYRDS1fMlf/xziXMiZY6NYcZvOix2ei61MQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVV//s4xNcACumFY7SRABJ4salnMPAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVWQQAAC7Rne717u2MBEDzBxszjJAIDoXwAAoSiGT2hAERkGg6OnZm+ws5Y5N7zlKXmZ6ZmZmZmadtKTt73+bzSnNr1+L3/pSb3vSbv+wscbMDyFe+wYHkIkExxs7Mz9/F6/8pN7vrKddte/f5oxSEzEstwCWfwGChsl//s4xL2AE3lPKLlKAAAAADSDgAAEk9CBuT2jA8qdn8BLP/YWOIwwQLRts9lstjqMxmMREAB75Yz1ClJGGEOA7KUXjIAgKSNvSgiAREAbsWueoKx0WFYWgkn+4UfFP+fw3DEAzgQyb1rXFt//X/yrEMVBpnOhYagTS3+a1taOz4+r95E4/BDx6zjLBEyhh0OH9df//LJm88rPe0RGJ9zQt/fasTioOtPqMcBcEIDDtbdrZyrUNbmZ8uv741/////+HO7QuPdQKxkfw70zf/mkdUF6wwo1RJUL//s4xJ4DwAABpAAAACAAADSAAAAEjI2kE0rTiJw/AGqhkyj+FU9OJ/LqqokGqnIFCP7Tiu5k0ubHdmaGqkq50kUtOHykSv3y/MUTKOBFV3Cw56mMEr0FHCYZW4WiqhoSUoDBSdU7/1BZL0NN5W7Tq+sjRWHZKLyImlWiLJgxzdwhHURKsO19Z/af4dw5AWcAgUxYuCZ8InwBr9YPjgi3GjgxdaNnxUPgJjS8dpTa0VkyYsM/6UYgBcCAMLp5nYmJIkZbRKgzFxgq2n/AeVYy/ocAPC2mUTKI//s4xP+AEXVi7RRmAAq6sW33FvACR7Jp8Lvd73bJ13vb++/EYgQgyOOJEh50EDanS90LoABygYQABzgAVFwADAKoR+0lQMSBhxownmmfzQoEzVTEOjUxEJUeZRz3Y0LRmGZa1kLodZDEZIocXCWSsIIULj4WYadEodisCRx94rKvJWCKWylqG+tLY5NDZZQNAbd/ERY8v+REN0kp8NeWc08GQCs637fhI1rqDGtQAEKLQMGJNpNYhxXFVEU3ELPEQJEy2oaAocMKAicCdYpNl+FE1kBEkhJ6//s4xMOACtS/XfyRgAFEDOy8ZBmgjx6p4UNgmcSCwqdEbsc3JQcf2KFlZGWUw8VKiKCwVQt3+HlN7TMIjXWOJDA0h+atULNYa5/KUNZOGoIxIZG/hgIYIOv8s/MvYKDR1ak181lQwoMYCBjNS/8mWH6w1hrrP/JY6s6tbPWGWssBiBQUEg5L/0ov5Xb93YSykkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xNEACuRtX+G8xQFokCx8jCUYqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoBAIBgMFBQOh0KAsBADxthkTx4IB4NFgeQ+AMOwMDAj3kyFmBRvTK7G4GRBkBjgqAsSQCAV+PZqQcZM0L4GaQmBYpgaQQgGqGYBhGIgcnP/+SbE+V2TWoD/p9A4NIANYEIDUBLA2qBwN5KwD1lUAzU8//QUs3LZqT5//s4xNmAClxpRaEkZYFYqOMAEAyJPnCoBtU7gevXIGjmgBogYAbKBIG40uBn5FAagYQGVkKBwFS//zTZ/daZuBr86g1EAW8gZwDQGGRiBicCgaRG4GJCkBkQJAYTQYGS28B4J0AfUVH//6fb724GaSeBjQdAaMKwGAgaBhUAhYeFrg8gYnAouRIDBINASHgMdBIf/////RJAoftDGq6V/pfDWwG6GGSAJOhSZ4qbxIiboZoSCTIKLUogIdBRyLIKzrebRG9oyI5bhnLN35gd2IBg+PQdK4Al//s4xJ4DwAABpAAAACAAADSAAAAE7Z4pXt5bz3dwpMpd7BzXNCWWAYBeBlA0VDSyQmBoQnlhoRRF/+uHSoTBUsHQ1/+gQy1bIsMyEIEkkUjRYwL6A1ipllEJVJoQmi51MeRUlOV0dq4si6NW85ppIlTaiCFfGbJm1JqRhVWGd//hkdVVP//2vqUYCLlXy3WAvcs6KA08O7v/xbSNEwQqQ1qqIwAAa5iSRoywoLYKSJdjkzRl0xoQZl/3VTiIqZrGkCpl7JoiIng00Qkp6l4s+xp06dcGhKRB//s4xP+AAAABpBQAACPYMye3J1ACSO1BUNLq2T1KLDoNG2iZIeZ+z/KlXoiu0mRACCSaOHNHQTDtGdIl8IpFkoKnFGAVQncvOLxtLCcztpOHFgbu5b2dUd9NECfREpu72oABCEazp823Kl2Wz2Ix7rZNkzGZmr+07lojqRFRWO83b////kQW3St5gQAgAUBB0yaY0QAy+N9X+MCdmEqk1gcR1C00jgRqLTEKYD6PAiMbgQZrkAqZs39bqkxMKDMRF65aqvGZjPXb/myjGRHnGOKpf0uQ/l/z//s4xOYADxSBg7z8gBFam218kw06//+2jQs20DGGK+7/xYaAlEuWxAEAUI5cc0iiWi/ZywVWH1s0iAPHwZiU2PeuahoNHnFSEpBxayI2JxxLI43VpppxlNL1zpzMcwKS771FTb9TzzO86c2RJlmS+idXfNp9//08t0ncsPV4NBx+aJsgThsIxc3CBtWRBAAAAJKPFLkxLy6ElmOKSCwpSWLnJogJe+RhKi8E5zFil4NpAWxEQ+YRkI0GNFAi5VEOFbfiKB7xfD2RKJBhCoYp1GLFIxR/xuDf//s4xN+ACdxFVcCYwEFzMWn8YYrREiC6IWeMwt9E2DMiP2JknTVbE0Ympz/xZAnkcYZYGgQUW0V4UgIBEoNQL+HBZwY2ICYDLVkBLxsTSv/4AcDjB4KQ0CPIoQ4XAOA1RIgVeOUILF42SUZDlGJqcMSdYAJQdxK1DPUxjSlzf8oCJYwEaUxjSlKhv/////zGM5SlmKAlYwEZSmMapWp//+hjSlLQoUrGAioMFdFQsjoroIrh2KpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xOsAC/07RaSwbMGZp6hyjIAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xOkAFTF3IFjYgAEKp89bgCABqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xJ4DwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xJ4DwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xJ4DwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq",
    },
    typewriter: {
      clips: [[0.05, 0.29], [0.4, 0.29], [0.75, 0.29], [1.1, 0.29], [1.45, 0.29], [1.8, 0.29], [2.15, 0.29], [2.5, 0.29], [2.85, 0.29], [3.2, 0.29], [3.55, 0.29], [3.9, 0.29]],
      deep: [1, 2],
      data: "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My4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xLQCzEF9KKMYa8jCA8AB3vhMqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xJ4DwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xJ4DwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//s4xJ4DwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq",
    },
  };
})();
