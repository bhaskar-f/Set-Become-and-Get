/* Translations for the standalone pages (/tools/, /typing/).
   Uses the same saved language as the main site ("setbget_locale").
   Hindi and Bengali text should be reviewed by a native speaker. */
(() => {
  const STORAGE = "setbget_locale";
  const D = {
    en: {
      "nav.home": "Home", "nav.services": "Services",
      "nav.jobs": "Jobs", "nav.tools": "Tools", "nav.typing": "Typing Arena", "nav.communities": "Communities",
      "foot.home": "Home", "foot.faqs": "FAQs", "foot.privacy": "Privacy", "foot.terms": "Terms", "foot.numberRush": "Number Rush",
      privacy: "Files stay on your device",
      toolsTitle: "File tools",
      toolsLede: "Get your application papers ready. Nothing is uploaded; everything happens in your browser.",
      tabResize: "Photo and signature", tabPdf: "Make one PDF", tabCompress: "Compress PDF", tabConvert: "Convert images", tabAge: "Age on cut-off date",
      kindPhoto: "Photo", kindSignature: "Signature", sizeRule: "Size rule",
      width: "Width (px)", height: "Height (px)", minKb: "Min KB", maxKb: "Max KB",
      sizeNote: "Sizes vary by exam. Always copy the size from the official notice.",
      choose_photo: "Choose your photo", choose_signature: "Choose your signature",
      dropHint: "JPG, PNG or WEBP. Tap to pick, or drop a file here.",
      readyFile: "READY FILE", wait_photo: "Your resized photo will appear here.", wait_signature: "Your resized signature will appear here.",
      cropHint: "Drag the picture inside the frame to position it. Arrow keys work too.", zoom: "Zoom",
      download_photo: "Download photo", download_signature: "Download signature", fits: "FITS",
      verdictFits: "Inside the {min}–{max} KB range.", verdictBig: "Still above {max} KB. Try a smaller width and height.", verdictSmall: "Below {min} KB. Try a clearer original or a larger size.",
      fitFill: "Crop to fill", fitWhole: "Fit whole picture", fitStretch: "Stretch", preview: "Preview of your file", closeViewer: "Close", zoomHint: "Tap or click a page to zoom.", openFull: "View full size", morePages: "{n} more pages not shown.",
      compressSigned: "This PDF is digitally signed. Changing it would break the signature, so it has been left as it is. Upload the original file.", compressFits: "Your PDF is {before} KB, already within {target} KB. Use the original.", compressKept: "Done: {before} KB to {after} KB. Your text and links stay as they were.", compressAsk: "Compress further?", compressAskText: "You will still get a PDF. To make it smaller, each page will be saved like a scanned copy.\n• You will not be able to select or search the text.\n• Links and fillable fields will stop working.\n• Small text may look blurry, so check it before you upload.", compressGo: "Compress further", compressCancel: "Keep my original", compressUnchanged: "Nothing was changed.",
      tapToChange: "tap to change", presetCustom: "My own size", presetCommon: "Common", presetPassport: "Passport style", presetLarger: "Larger",
      cropAria: "Your framed picture. Drag to move it, or use the arrow keys.",
      addFiles: "Add PDFs or photos", addFilesHint: "Certificates, marksheets or scanned pages. Add as many as you need.",
      pagesOrder: "PAGES IN ORDER", pdfEmpty: "Added files appear here. Use the arrows to change the order.",
      makePdf: "Make one PDF", downloadPdf: "Download PDF",
      pdfNote: "Photos are placed one per A4 page. Password-protected PDFs cannot be joined.",
      pdfWorking: "Putting your pages together…", pdfDone: "Done: {n} pages, {kb} KB.",
      pdfLocked: "One PDF is password-protected and cannot be joined.", pdfFailed: "Something went wrong with one of the files. Remove it and try again.",
      pdfLoadFailed: "The PDF tool could not load. Check your connection and try again.",
      moveUp: "Move up", moveDown: "Move down", remove: "Remove", kindPdf: "PDF", kindImage: "Image",
      compressPick: "Choose a PDF", compressPickHint: "For example a certificate that is over the upload limit.",
      howSmall: "HOW SMALL", levelLight: "Light", levelBalanced: "Balanced", levelStrong: "Strong",
      keepUnder: "Keep under (KB, optional)", compressRun: "Compress PDF", smaller: "SMALLER",
      compressNote: "Your file stays a PDF. The tool first tries to keep text and links as they are, and asks before going further. Check the result before you upload it.",
      compressLoading: "Loading the PDF tools…", compressPage: "Compressing page {page} of {total}…", compressTrying: "Trying smaller, page {page} of {total}…",
      compressResult: "{before} KB → {after} KB ({pct}% smaller).", compressStill: " Still above {target} KB; try Strong.",
      compressAlready: "Your PDF is already small ({before} KB). Compressing would make it larger, so keep the original.",
      compressLocked: "This PDF is password-protected and cannot be compressed.", compressFailed: "This PDF could not be compressed. Check your connection and try again.",
      compressNotPdf: "Please choose a PDF file.",
      chooseImage: "Choose an image", chooseImageHint: "JPG, PNG or WEBP.", convertTo: "CONVERT TO", quality: "Quality",
      convertWaiting: "Pick an image to convert.", noWebp: "This browser cannot make WEBP files. Choose JPG or PNG.", downloadExt: "Download {ext}",
      dob: "Your date of birth", cutoff: "Cut-off date from the notice", minAge: "Minimum age (optional)", maxAge: "Maximum age (optional)",
      calculate: "Calculate", ageEmpty: "Your exact age on the cut-off date appears here.", years: "years",
      ageDetail: "{y} years, {m} months and {d} days on {date}.", ageAfter: "The date of birth is after the cut-off date. Check both dates.",
      within: "WITHIN LIMIT", outside: "OUTSIDE LIMIT",
      relaxNote: "Category relaxations (for example SC, ST, OBC, PwBD) are not added. Check them in the notice.",
      typingTitle: "Typing Arena", len30: "30 sec", len60: "1 min", len120: "2 min", seconds: "seconds", wpm: "WPM", accuracy: "% accuracy",
      typeHere: "Type here. The timer starts with your first key.", startTyping: "Start typing", restart: "Restart (Esc)",
      levelLabel: "Level", level1: "Home row", level2: "Common words", level3: "Sentences", level4: "Office records", level5: "Official letters", levelGoal: "Goal: {w} WPM with {a}% accuracy", levelPassed: "Level passed. The next one is open.", allPassed: "You passed the final level.", levelFailed: "To pass, reach {w} WPM with {a}% accuracy.", nextLevel: "Next level",
      rankBeginner: "Beginner", rankAverage: "Average", rankIntermediate: "Intermediate", rankAdvanced: "Advanced", rankNext: "{w} WPM more to reach {rank}.", rankTop: "You are in the top rank.", sinceLast: "Change from your last run: {w} WPM.",
      resultSlip: "RESULT SLIP · {n} SECONDS", wordsPerMinute: "words per minute", accuracyLabel: "Accuracy", correctWords: "Correct words",
      practise: "Letters to practise", none: "none", newBest: "NEW BEST", typeAgain: "Type again", best: "Best",
      typingNote: "English typing practice. Not an official exam score. Your best score is saved on this device.",
    },
    hi: {
      "nav.home": "होम", "nav.services": "सेवाएँ",
      "nav.jobs": "नौकरियाँ", "nav.tools": "टूल्स", "nav.typing": "टाइपिंग एरीना", "nav.communities": "समुदाय",
      "foot.home": "होम", "foot.faqs": "सामान्य प्रश्न", "foot.privacy": "गोपनीयता", "foot.terms": "शर्तें", "foot.numberRush": "नंबर रश",
      privacy: "फ़ाइलें आपके डिवाइस पर ही रहती हैं",
      toolsTitle: "फ़ाइल टूल्स",
      toolsLede: "आवेदन के कागज़ तैयार करें। कुछ भी अपलोड नहीं होता; सब कुछ आपके ब्राउज़र में होता है।",
      tabResize: "फ़ोटो और हस्ताक्षर", tabPdf: "एक PDF बनाएँ", tabCompress: "PDF छोटा करें", tabConvert: "इमेज बदलें", tabAge: "कट-ऑफ़ तिथि पर आयु",
      kindPhoto: "फ़ोटो", kindSignature: "हस्ताक्षर", sizeRule: "साइज़ नियम",
      width: "चौड़ाई (px)", height: "ऊँचाई (px)", minKb: "न्यूनतम KB", maxKb: "अधिकतम KB",
      sizeNote: "हर परीक्षा का साइज़ अलग होता है। साइज़ हमेशा आधिकारिक सूचना से लें।",
      choose_photo: "अपनी फ़ोटो चुनें", choose_signature: "अपना हस्ताक्षर चुनें",
      dropHint: "JPG, PNG या WEBP। चुनने के लिए टैप करें या फ़ाइल यहाँ छोड़ें।",
      readyFile: "तैयार फ़ाइल", wait_photo: "आपकी छोटी की गई फ़ोटो यहाँ दिखेगी।", wait_signature: "आपका छोटा किया गया हस्ताक्षर यहाँ दिखेगा।",
      cropHint: "फ़्रेम के अंदर तस्वीर को खींचकर सही जगह रखें। ऐरो कुंजियाँ भी काम करती हैं।", zoom: "ज़ूम",
      download_photo: "फ़ोटो डाउनलोड करें", download_signature: "हस्ताक्षर डाउनलोड करें", fits: "सही है",
      verdictFits: "{min}–{max} KB की सीमा के अंदर है।", verdictBig: "अभी भी {max} KB से ज़्यादा है। चौड़ाई और ऊँचाई कम करके देखें।", verdictSmall: "{min} KB से कम है। साफ़ मूल फ़ाइल या बड़ा साइज़ आज़माएँ।",
      fitFill: "काटकर भरें", fitWhole: "पूरी तस्वीर रखें", fitStretch: "खींचकर भरें", preview: "आपकी फ़ाइल की झलक", closeViewer: "बंद करें", zoomHint: "ज़ूम करने के लिए पेज पर टैप या क्लिक करें।", openFull: "पूरे आकार में देखें", morePages: "{n} और पेज नहीं दिखाए गए।",
      compressSigned: "इस PDF पर डिजिटल हस्ताक्षर है। बदलने से हस्ताक्षर टूट जाएगा, इसलिए इसे वैसा ही रखा गया है। मूल फ़ाइल अपलोड करें।", compressFits: "आपकी PDF {before} KB है, जो पहले से {target} KB के भीतर है। मूल फ़ाइल इस्तेमाल करें।", compressKept: "हो गया: {before} KB से {after} KB। आपका टेक्स्ट और लिंक पहले जैसे हैं।", compressAsk: "और छोटा करें?", compressAskText: "आपको PDF ही मिलेगी। उसे छोटा करने के लिए हर पेज स्कैन की गई कॉपी की तरह सेव होगा।\n• टेक्स्ट चुना या खोजा नहीं जा सकेगा।\n• लिंक और भरने वाले खाने काम नहीं करेंगे।\n• छोटा टेक्स्ट धुंधला दिख सकता है, इसलिए अपलोड से पहले जाँच लें।", compressGo: "और छोटा करें", compressCancel: "मूल फ़ाइल रखें", compressUnchanged: "कुछ नहीं बदला गया।",
      tapToChange: "बदलने के लिए टैप करें", presetCustom: "मेरा अपना साइज़", presetCommon: "सामान्य", presetPassport: "पासपोर्ट जैसा", presetLarger: "बड़ा",
      cropAria: "फ़्रेम में आपकी तस्वीर। खिसकाने के लिए खींचें या ऐरो कुंजियाँ दबाएँ।",
      addFiles: "PDF या फ़ोटो जोड़ें", addFilesHint: "प्रमाणपत्र, मार्कशीट या स्कैन किए पेज। जितने चाहें जोड़ें।",
      pagesOrder: "पेजों का क्रम", pdfEmpty: "जोड़ी गई फ़ाइलें यहाँ दिखेंगी। क्रम बदलने के लिए तीर इस्तेमाल करें।",
      makePdf: "एक PDF बनाएँ", downloadPdf: "PDF डाउनलोड करें",
      pdfNote: "हर फ़ोटो एक A4 पेज पर रखी जाती है। पासवर्ड वाली PDF जोड़ी नहीं जा सकती।",
      pdfWorking: "आपके पेज जोड़े जा रहे हैं…", pdfDone: "हो गया: {n} पेज, {kb} KB।",
      pdfLocked: "एक PDF पासवर्ड से सुरक्षित है, उसे जोड़ा नहीं जा सकता।", pdfFailed: "किसी एक फ़ाइल में समस्या है। उसे हटाकर फिर कोशिश करें।",
      pdfLoadFailed: "PDF टूल लोड नहीं हो सका। इंटरनेट जाँचकर फिर कोशिश करें।",
      moveUp: "ऊपर ले जाएँ", moveDown: "नीचे ले जाएँ", remove: "हटाएँ", kindPdf: "PDF", kindImage: "इमेज",
      compressPick: "एक PDF चुनें", compressPickHint: "जैसे कोई प्रमाणपत्र जो अपलोड सीमा से बड़ा है।",
      howSmall: "कितना छोटा", levelLight: "हल्का", levelBalanced: "संतुलित", levelStrong: "ज़्यादा",
      keepUnder: "इससे कम रखें (KB, वैकल्पिक)", compressRun: "PDF छोटा करें", smaller: "छोटी हुई",
      compressNote: "आपकी फ़ाइल PDF ही रहती है। टूल पहले टेक्स्ट और लिंक वैसे ही रखने की कोशिश करता है, और आगे बढ़ने से पहले पूछता है। अपलोड से पहले नतीजा जाँच लें।",
      compressLoading: "PDF टूल लोड हो रहे हैं…", compressPage: "पेज {page} / {total} छोटा हो रहा है…", compressTrying: "और छोटा कर रहे हैं, पेज {page} / {total}…",
      compressResult: "{before} KB → {after} KB ({pct}% छोटा)।", compressStill: " अभी भी {target} KB से ज़्यादा है; 'ज़्यादा' चुनें।",
      compressAlready: "आपकी PDF पहले से छोटी है ({before} KB)। छोटा करने से वह बड़ी हो जाएगी, इसलिए मूल फ़ाइल रखें।",
      compressLocked: "यह PDF पासवर्ड से सुरक्षित है, इसे छोटा नहीं किया जा सकता।", compressFailed: "यह PDF छोटी नहीं हो सकी। इंटरनेट जाँचकर फिर कोशिश करें।",
      compressNotPdf: "कृपया एक PDF फ़ाइल चुनें।",
      chooseImage: "एक इमेज चुनें", chooseImageHint: "JPG, PNG या WEBP।", convertTo: "इसमें बदलें", quality: "क्वालिटी",
      convertWaiting: "बदलने के लिए एक इमेज चुनें।", noWebp: "यह ब्राउज़र WEBP फ़ाइल नहीं बना सकता। JPG या PNG चुनें।", downloadExt: "{ext} डाउनलोड करें",
      dob: "आपकी जन्म तिथि", cutoff: "सूचना में दी गई कट-ऑफ़ तिथि", minAge: "न्यूनतम आयु (वैकल्पिक)", maxAge: "अधिकतम आयु (वैकल्पिक)",
      calculate: "गणना करें", ageEmpty: "कट-ऑफ़ तिथि पर आपकी सही आयु यहाँ दिखेगी।", years: "वर्ष",
      ageDetail: "{date} को {y} वर्ष, {m} महीने और {d} दिन।", ageAfter: "जन्म तिथि कट-ऑफ़ तिथि के बाद की है। दोनों तिथियाँ जाँचें।",
      within: "सीमा में", outside: "सीमा से बाहर",
      relaxNote: "वर्ग के अनुसार छूट (जैसे SC, ST, OBC, PwBD) शामिल नहीं है। इसे सूचना में देखें।",
      typingTitle: "टाइपिंग एरीना", len30: "30 सेकंड", len60: "1 मिनट", len120: "2 मिनट", seconds: "सेकंड", wpm: "WPM", accuracy: "% सटीकता",
      typeHere: "यहाँ टाइप करें। पहली कुंजी दबाते ही टाइमर शुरू होगा।", startTyping: "टाइप करना शुरू करें", restart: "फिर से शुरू करें (Esc)",
      levelLabel: "लेवल", level1: "होम रो", level2: "आम शब्द", level3: "वाक्य", level4: "दफ़्तर के रिकॉर्ड", level5: "सरकारी पत्र", levelGoal: "लक्ष्य: {w} WPM और {a}% सटीकता", levelPassed: "लेवल पास हुआ। अगला लेवल खुल गया है।", allPassed: "आपने आख़िरी लेवल पास कर लिया।", levelFailed: "पास होने के लिए {w} WPM और {a}% सटीकता चाहिए।", nextLevel: "अगला लेवल",
      rankBeginner: "शुरुआती", rankAverage: "औसत", rankIntermediate: "मध्यम", rankAdvanced: "उन्नत", rankNext: "{rank} तक पहुँचने के लिए {w} WPM और।", rankTop: "आप सबसे ऊँचे स्तर पर हैं।", sinceLast: "पिछली बार से बदलाव: {w} WPM।",
      resultSlip: "रिज़ल्ट स्लिप · {n} सेकंड", wordsPerMinute: "शब्द प्रति मिनट", accuracyLabel: "सटीकता", correctWords: "सही शब्द",
      practise: "अभ्यास के अक्षर", none: "कोई नहीं", newBest: "नया रिकॉर्ड", typeAgain: "फिर से टाइप करें", best: "सबसे अच्छा",
      typingNote: "अंग्रेज़ी टाइपिंग अभ्यास। यह आधिकारिक परीक्षा स्कोर नहीं है। आपका सबसे अच्छा स्कोर इसी डिवाइस पर सहेजा जाता है।",
    },
    bn: {
      "nav.home": "হোম", "nav.services": "পরিষেবা",
      "nav.jobs": "চাকরি", "nav.tools": "টুলস", "nav.typing": "টাইপিং অ্যারেনা", "nav.communities": "কমিউনিটি",
      "foot.home": "হোম", "foot.faqs": "প্রশ্নোত্তর", "foot.privacy": "গোপনীয়তা", "foot.terms": "শর্তাবলী", "foot.numberRush": "নাম্বার রাশ",
      privacy: "ফাইল আপনার ডিভাইসেই থাকে",
      toolsTitle: "ফাইল টুলস",
      toolsLede: "আবেদনের কাগজপত্র তৈরি করুন। কিছুই আপলোড হয় না; সবকিছু আপনার ব্রাউজারেই হয়।",
      tabResize: "ছবি ও স্বাক্ষর", tabPdf: "একটি PDF তৈরি করুন", tabCompress: "PDF ছোট করুন", tabConvert: "ছবি রূপান্তর", tabAge: "কাট-অফ তারিখে বয়স",
      kindPhoto: "ছবি", kindSignature: "স্বাক্ষর", sizeRule: "সাইজের নিয়ম",
      width: "প্রস্থ (px)", height: "উচ্চতা (px)", minKb: "সর্বনিম্ন KB", maxKb: "সর্বোচ্চ KB",
      sizeNote: "প্রতিটি পরীক্ষার সাইজ আলাদা। সাইজ সবসময় সরকারি বিজ্ঞপ্তি থেকে নিন।",
      choose_photo: "আপনার ছবি বেছে নিন", choose_signature: "আপনার স্বাক্ষর বেছে নিন",
      dropHint: "JPG, PNG বা WEBP। বেছে নিতে ট্যাপ করুন বা ফাইল এখানে ছাড়ুন।",
      readyFile: "তৈরি ফাইল", wait_photo: "আপনার ছোট করা ছবি এখানে দেখা যাবে।", wait_signature: "আপনার ছোট করা স্বাক্ষর এখানে দেখা যাবে।",
      cropHint: "ফ্রেমের ভেতরে ছবি টেনে ঠিক জায়গায় রাখুন। অ্যারো কী-ও কাজ করে।", zoom: "জুম",
      download_photo: "ছবি ডাউনলোড করুন", download_signature: "স্বাক্ষর ডাউনলোড করুন", fits: "ঠিক আছে",
      verdictFits: "{min}–{max} KB সীমার মধ্যে আছে।", verdictBig: "এখনও {max} KB-র বেশি। প্রস্থ ও উচ্চতা কমিয়ে দেখুন।", verdictSmall: "{min} KB-র কম। আরও পরিষ্কার মূল ফাইল বা বড় সাইজ চেষ্টা করুন।",
      fitFill: "কেটে ভরুন", fitWhole: "পুরো ছবি রাখুন", fitStretch: "টেনে ভরুন", preview: "আপনার ফাইলের ঝলক", closeViewer: "বন্ধ করুন", zoomHint: "জুম করতে পাতায় ট্যাপ বা ক্লিক করুন।", openFull: "পুরো আকারে দেখুন", morePages: "আরও {n}টি পাতা দেখানো হয়নি।",
      compressSigned: "এই PDF-এ ডিজিটাল স্বাক্ষর আছে। বদলালে স্বাক্ষর নষ্ট হবে, তাই এটি যেমন ছিল তেমনই রাখা হয়েছে। মূল ফাইলটি আপলোড করুন।", compressFits: "আপনার PDF {before} KB, যা আগেই {target} KB-এর মধ্যে। মূল ফাইলটি ব্যবহার করুন।", compressKept: "হয়ে গেছে: {before} KB থেকে {after} KB। আপনার লেখা ও লিঙ্ক আগের মতোই আছে।", compressAsk: "আরও ছোট করবেন?", compressAskText: "আপনি PDF-ই পাবেন। ছোট করার জন্য প্রতিটি পাতা স্ক্যান করা কপির মতো সেভ হবে।\n• লেখা নির্বাচন বা খোঁজা যাবে না।\n• লিঙ্ক ও পূরণ করার ঘর কাজ করবে না।\n• ছোট লেখা ঝাপসা দেখাতে পারে, তাই আপলোডের আগে দেখে নিন।", compressGo: "আরও ছোট করুন", compressCancel: "মূল ফাইল রাখুন", compressUnchanged: "কিছুই বদলানো হয়নি।",
      tapToChange: "বদলাতে ট্যাপ করুন", presetCustom: "আমার নিজের সাইজ", presetCommon: "সাধারণ", presetPassport: "পাসপোর্ট ধাঁচের", presetLarger: "বড়",
      cropAria: "ফ্রেমে আপনার ছবি। সরাতে টানুন বা অ্যারো কী চাপুন।",
      addFiles: "PDF বা ছবি যোগ করুন", addFilesHint: "সার্টিফিকেট, মার্কশিট বা স্ক্যান করা পাতা। যত দরকার যোগ করুন।",
      pagesOrder: "পাতার ক্রম", pdfEmpty: "যোগ করা ফাইল এখানে দেখা যাবে। ক্রম বদলাতে তীর ব্যবহার করুন।",
      makePdf: "একটি PDF তৈরি করুন", downloadPdf: "PDF ডাউনলোড করুন",
      pdfNote: "প্রতিটি ছবি একটি A4 পাতায় বসে। পাসওয়ার্ড দেওয়া PDF জোড়া যায় না।",
      pdfWorking: "আপনার পাতাগুলি জোড়া হচ্ছে…", pdfDone: "হয়ে গেছে: {n} পাতা, {kb} KB।",
      pdfLocked: "একটি PDF পাসওয়ার্ড দিয়ে সুরক্ষিত, তাই জোড়া যাবে না।", pdfFailed: "একটি ফাইলে সমস্যা হয়েছে। সেটি সরিয়ে আবার চেষ্টা করুন।",
      pdfLoadFailed: "PDF টুল লোড হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।",
      moveUp: "উপরে সরান", moveDown: "নিচে সরান", remove: "সরিয়ে দিন", kindPdf: "PDF", kindImage: "ছবি",
      compressPick: "একটি PDF বেছে নিন", compressPickHint: "যেমন কোনো সার্টিফিকেট যা আপলোড সীমার চেয়ে বড়।",
      howSmall: "কতটা ছোট", levelLight: "হালকা", levelBalanced: "মাঝারি", levelStrong: "বেশি",
      keepUnder: "এর নিচে রাখুন (KB, ঐচ্ছিক)", compressRun: "PDF ছোট করুন", smaller: "ছোট হয়েছে",
      compressNote: "আপনার ফাইল PDF-ই থাকে। টুলটি প্রথমে লেখা ও লিঙ্ক আগের মতো রাখার চেষ্টা করে, আর বেশি ছোট করার আগে জিজ্ঞেস করে। আপলোডের আগে ফল দেখে নিন।",
      compressLoading: "PDF টুল লোড হচ্ছে…", compressPage: "পাতা {page} / {total} ছোট করা হচ্ছে…", compressTrying: "আরও ছোট করা হচ্ছে, পাতা {page} / {total}…",
      compressResult: "{before} KB → {after} KB ({pct}% ছোট)।", compressStill: " এখনও {target} KB-র বেশি; 'বেশি' বেছে নিন।",
      compressAlready: "আপনার PDF আগে থেকেই ছোট ({before} KB)। ছোট করলে আরও বড় হবে, তাই মূল ফাইলটি রাখুন।",
      compressLocked: "এই PDF পাসওয়ার্ড দিয়ে সুরক্ষিত, তাই ছোট করা যাবে না।", compressFailed: "এই PDF ছোট করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।",
      compressNotPdf: "অনুগ্রহ করে একটি PDF ফাইল বেছে নিন।",
      chooseImage: "একটি ছবি বেছে নিন", chooseImageHint: "JPG, PNG বা WEBP।", convertTo: "যাতে রূপান্তর হবে", quality: "কোয়ালিটি",
      convertWaiting: "রূপান্তরের জন্য একটি ছবি বেছে নিন।", noWebp: "এই ব্রাউজার WEBP ফাইল তৈরি করতে পারে না। JPG বা PNG বেছে নিন।", downloadExt: "{ext} ডাউনলোড করুন",
      dob: "আপনার জন্ম তারিখ", cutoff: "বিজ্ঞপ্তির কাট-অফ তারিখ", minAge: "সর্বনিম্ন বয়স (ঐচ্ছিক)", maxAge: "সর্বোচ্চ বয়স (ঐচ্ছিক)",
      calculate: "হিসাব করুন", ageEmpty: "কাট-অফ তারিখে আপনার সঠিক বয়স এখানে দেখা যাবে।", years: "বছর",
      ageDetail: "{date} তারিখে {y} বছর, {m} মাস ও {d} দিন।", ageAfter: "জন্ম তারিখ কাট-অফ তারিখের পরে। দুটি তারিখই দেখে নিন।",
      within: "সীমার মধ্যে", outside: "সীমার বাইরে",
      relaxNote: "শ্রেণিভিত্তিক ছাড় (যেমন SC, ST, OBC, PwBD) যোগ করা হয়নি। বিজ্ঞপ্তিতে দেখে নিন।",
      typingTitle: "টাইপিং অ্যারেনা", len30: "৩০ সেকেন্ড", len60: "১ মিনিট", len120: "২ মিনিট", seconds: "সেকেন্ড", wpm: "WPM", accuracy: "% নির্ভুলতা",
      typeHere: "এখানে টাইপ করুন। প্রথম কী চাপলেই টাইমার শুরু হবে।", startTyping: "টাইপ করা শুরু করুন", restart: "আবার শুরু (Esc)",
      levelLabel: "লেভেল", level1: "হোম রো", level2: "সাধারণ শব্দ", level3: "বাক্য", level4: "অফিসের নথি", level5: "সরকারি চিঠি", levelGoal: "লক্ষ্য: {w} WPM ও {a}% নির্ভুলতা", levelPassed: "লেভেল পাস হয়েছে। পরেরটি খুলে গেছে।", allPassed: "আপনি শেষ লেভেল পাস করেছেন।", levelFailed: "পাস করতে {w} WPM ও {a}% নির্ভুলতা দরকার।", nextLevel: "পরের লেভেল",
      rankBeginner: "নতুন", rankAverage: "গড়", rankIntermediate: "মাঝারি", rankAdvanced: "দক্ষ", rankNext: "{rank} স্তরে পৌঁছতে আরও {w} WPM।", rankTop: "আপনি সর্বোচ্চ স্তরে আছেন।", sinceLast: "আগের বার থেকে পরিবর্তন: {w} WPM।",
      resultSlip: "ফলাফল স্লিপ · {n} সেকেন্ড", wordsPerMinute: "শব্দ প্রতি মিনিট", accuracyLabel: "নির্ভুলতা", correctWords: "সঠিক শব্দ",
      practise: "অনুশীলনের অক্ষর", none: "নেই", newBest: "নতুন রেকর্ড", typeAgain: "আবার টাইপ করুন", best: "সেরা",
      typingNote: "ইংরেজি টাইপিং অনুশীলন। এটি সরকারি পরীক্ষার স্কোর নয়। আপনার সেরা স্কোর এই ডিভাইসেই সংরক্ষিত থাকে।",
    },
  };

  let locale = "en";
  try { locale = localStorage.getItem(STORAGE) || "en"; } catch { /* storage unavailable */ }
  if (!D[locale]) locale = "en";

  function t(key, values = {}) {
    const text = D[locale][key] ?? D.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => (values[name] ?? `{${name}}`));
  }
  function apply() {
    document.documentElement.lang = locale;
    document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll("[data-t-placeholder]").forEach((el) => { el.placeholder = t(el.dataset.tPlaceholder); });
    document.querySelectorAll("[data-t-aria]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.tAria)); });
    const select = document.querySelector("#localeSelector");
    if (select && select.value !== locale) select.value = locale;
  }
  function setLocale(next) {
    if (!D[next] || next === locale) return;
    locale = next;
    try { localStorage.setItem(STORAGE, next); } catch { /* storage unavailable */ }
    apply();
    document.dispatchEvent(new CustomEvent("setbget:localechange", { detail: { locale } }));
  }
  window.SetBGetPageI18n = { t, setLocale, get locale() { return locale; } };
  const start = () => {
    apply();
    document.querySelector("#localeSelector")?.addEventListener("change", (event) => setLocale(event.target.value));
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
