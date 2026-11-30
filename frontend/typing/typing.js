/* Typing Arena: a timed English typing test on paper. */
(() => {
  // Level 2: frequently used, real English words (duplicates are removed automatically).
  const BANK = [...new Set(`about above across after again against almost along always among answer around attend balance before behind below better between board bring build business button careful carry centre certain change check choose clean clear close coffee college common company complete control correct country course create current customer daily dance decide delay deliver desk detail develop different direct doctor double draft drive during early earn easy effort email employ enough enter equal event every exact example expect explain family farmer father field final finish follow forest forward friend future garden gather general glass govern ground group growth guide handle happen health heavy helpful history honest hospital household however human idea important improve include income indeed inform inside instead interest island journey judge kitchen knowledge language large later laugh leader learn leave letter library listen little local machine manage market matter mean measure medical member memory method middle minute mission modern money month mother mountain move music nation nature nearby necessary neighbour never night normal notice number office often online open order other outside owner paper parent party patient pattern payment period person place plain planet plant please point police poor popular position possible power practice prepare present pretty price prime private problem process produce program project proper protect provide public purpose quality question quiet quick radio raise range reach ready reason receive record reduce region remain remember repair repeat report require rest result return review right river round route safe salary same school science season second secret select sense service several share shop short should simple single sister small smooth social society solve sound source speak special speed spend spring square staff stand start station stay steady stone store story street strong student study subject success sudden summer supply support sure system table teacher team tell thank thing think third those though thought through ticket tight today together tomorrow toward town trade train travel trouble trust truth under unit until upon urgent usual valley value various view village visit voice wait walk warm watch water weather week weight welcome western whole window winter within without woman wonder worker world worry write yellow young time work home state exam date result list post apply skill learn light target goal focus level point rule law court bank road energy food plan test rank score merit seat`.split(/\s+/).filter(Boolean))];
  const $ = (selector) => document.querySelector(selector);
  const T = (key, values) => (window.SetBGetPageI18n ? window.SetBGetPageI18n.t(key, values) : key);
  const STORE = "setbget-typing-best";
  const readBest = () => { try { return Number(localStorage.getItem(STORE)) || 0; } catch { return 0; } };
  const saveBest = (value) => { try { localStorage.setItem(STORE, String(value)); } catch { /* storage unavailable */ } };

  // Key sounds are made with the Web Audio API, so no audio files are needed.
  // Modes: mechanical keyboard, typewriter, or off. The choice is remembered.
  const SOUND_STORE = "setbget-typing-sound";
  const SOUND_MODES = ["mechanical", "typewriter", "off"];
  const SOUND_LABELS = { mechanical: "Sound: Mechanical", typewriter: "Sound: Typewriter", off: "Sound: Off" };
  const readSound = () => {
    try {
      const saved = localStorage.getItem(SOUND_STORE);
      return SOUND_MODES.includes(saved) ? saved : "mechanical";
    } catch { return "mechanical"; }
  };
  let soundMode = readSound();
  let audio = null;
  let noise = null;
  let audioBroken = false;
  let keyHeard = false;

  // Creates the audio engine on first use (browsers only allow this after a key press or click).
  function audioReady() {
    if (soundMode === "off" || audioBroken) return null;
    if (!audio) {
      const Engine = window.AudioContext || window.webkitAudioContext;
      if (!Engine) { audioBroken = true; return null; }
      try {
        audio = new Engine();
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.12), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      } catch { audioBroken = true; audio = null; return null; }
    }
    if (audio.state === "suspended") audio.resume().catch(() => { /* ignored */ });
    return audio;
  }
  // A short filtered burst of noise: the "click" part of a key.
  function burst(ctx, when, { type, freq, q, gain, decay }) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(when);
    source.stop(when + decay + 0.01);
  }
  // A short falling tone: the "thock" or the metal "ping".
  function tone(ctx, when, { wave, from, to, gain, decay }) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(to, 20), when + decay);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + decay + 0.01);
  }
  // kind: "key", "space", "back" or "wrong"
  function playKey(kind) {
    const ctx = audioReady();
    if (!ctx) return;
    const t = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    const space = kind === "space";
    if (soundMode === "mechanical") {
      if (kind === "back") {
        burst(ctx, t, { type: "bandpass", freq: 2200 * jitter, q: 1, gain: 0.18, decay: 0.02 });
        tone(ctx, t, { wave: "sine", from: 150 * jitter, to: 90, gain: 0.15, decay: 0.04 });
        return;
      }
      burst(ctx, t, { type: "bandpass", freq: (space ? 1800 : 3200) * jitter, q: 1.2, gain: 0.32, decay: 0.025 });
      tone(ctx, t, { wave: "triangle", from: (space ? 120 : 200) * jitter, to: space ? 60 : 90, gain: space ? 0.45 : 0.36, decay: space ? 0.09 : 0.06 });
      if (kind === "wrong") tone(ctx, t, { wave: "square", from: 95, to: 70, gain: 0.08, decay: 0.08 });
      return;
    }
    // Typewriter: sharp strike, metal ping and a heavy thunk.
    if (kind === "back") {
      burst(ctx, t, { type: "highpass", freq: 2000, q: 0.7, gain: 0.2, decay: 0.015 });
      tone(ctx, t, { wave: "sine", from: 130 * jitter, to: 70, gain: 0.25, decay: 0.05 });
      return;
    }
    burst(ctx, t, { type: "highpass", freq: 2500 * jitter, q: 0.7, gain: 0.42, decay: 0.018 });
    tone(ctx, t, { wave: "square", from: 2200 * jitter, to: 1400, gain: 0.06, decay: 0.03 });
    tone(ctx, t, { wave: "sine", from: (space ? 95 : 150) * jitter, to: 60, gain: space ? 0.55 : 0.45, decay: space ? 0.1 : 0.07 });
    if (space) burst(ctx, t, { type: "lowpass", freq: 500, q: 0.7, gain: 0.35, decay: 0.08 });
    if (kind === "wrong") tone(ctx, t, { wave: "square", from: 110, to: 80, gain: 0.07, decay: 0.07 });
  }
  // Typewriter bell when the line of words moves on.
  function playBell() {
    const ctx = audioReady();
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(ctx, t, { wave: "sine", from: 2400, to: 2390, gain: 0.22, decay: 0.9 });
    tone(ctx, t, { wave: "sine", from: 3600, to: 3590, gain: 0.08, decay: 0.6 });
  }
  function showSound() {
    const button = $("#typingSound");
    if (!button) return;
    button.textContent = SOUND_LABELS[soundMode];
    button.setAttribute("aria-pressed", String(soundMode !== "off"));
    button.title = "Click or press F2 to change the key sound";
  }
  function cycleSound() {
    soundMode = SOUND_MODES[(SOUND_MODES.indexOf(soundMode) + 1) % SOUND_MODES.length];
    try { localStorage.setItem(SOUND_STORE, soundMode); } catch { /* storage unavailable */ }
    showSound();
    playKey("key");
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
    return { list: LEVELS[level - 1].make(), index: 0, typed: "", results: [], good: 0, keys: 0, wrong: 0, miss: {}, started: 0, elapsed: 0, over: false };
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

  function renderWords() {
    const start = Math.floor(state.index / 14) * 14;
    const box = $("#typingWords");
    box.replaceChildren(...state.list.slice(start, start + 28).map((word, offset) => {
      const position = start + offset;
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
    }));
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
    const before = state.index;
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
    // Typewriter bell when the line of words moves on.
    if (soundMode === "typewriter" && Math.floor(state.index / 14) > Math.floor(before / 14)) playBell();
  }
  // Plays the sound for a physical key press. Phone keyboards that report no real key are handled in the input event.
  function keySound(event) {
    if (soundMode === "off" || state.over || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const key = event.key;
    let kind;
    if (key === "Backspace") kind = "back";
    else if (key === " ") kind = "space";
    else if (key && key.length === 1) kind = key === target()[state.typed.length] ? "key" : "wrong";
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

    // Sound button: uses #typingSound if the page has one, otherwise adds a small one under the level goal.
    let soundButton = $("#typingSound");
    if (!soundButton) {
      soundButton = document.createElement("button");
      soundButton.id = "typingSound";
      soundButton.type = "button";
      soundButton.style.cssText = "margin:0.35rem 0;padding:0.3rem 0.8rem;font:inherit;font-size:0.85em;cursor:pointer;border:1px solid currentColor;border-radius:999px;background:transparent;color:inherit;";
      const goal = $("#typingGoal");
      if (goal && goal.parentNode) goal.insertAdjacentElement("afterend", soundButton);
    }
    showSound();
    soundButton.addEventListener("click", () => { cycleSound(); input.focus({ preventScroll: true }); });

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
  });
})();
