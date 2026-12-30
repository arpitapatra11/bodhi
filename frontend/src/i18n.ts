export type Lang = "en" | "hi";
const en = {
  brand: "Bodhi", hello: "Hello, I’m Bodhi", ask: "What are you studying today?",
  consentTitle: "before we start", hiName: "Hi", upload: "Add photos & files", uploadSub: "Upload from computer", library: "Add from library", librarySub: "Browse and search your files", add: "Add", dictate: "Dictate", voice: "Voice mode", soon: "Coming soon.", search: "Search chats", side: "Toggle sidebar", lib: "Library", moreNav: "More", pinned: "Pinned", recents: "Recents", pin: "Pin", unpin: "Unpin", student: "Student", font: "Dyslexic Mode", noChats: "No chats yet", thinking: "Bodhi is thinking", more: "Show more", less: "Show less", expand: "Expand", shrink: "Shrink",
  consent: "Bodhi stores your first name, a random session ID, which answers were right or wrong, how long you took and which buttons you pressed. Your passage and answers are sent to Google’s Gemini service to create and check questions. Please do not type personal details.",
  adult: "I am 18 or older. (required)", keep: "You may also store the text of my answers to improve Bodhi. (optional)", go: "Continue", next: "Next", greet: "Hello",
  name: "First name", passage: "Passage, in English", answer: "Your answer", askBtn: "Ask me a question", check: "Check my answer", wait: "Thinking…",
  tooLong: "Please shorten your passage to 4000 characters.", sameQ: "The same question, now in Hindi.",
  unsure: "I’m not sure this explanation is fully right. Please check it against your textbook.",
  source: "From your passage", everyday: "Everyday Hindi", formal: "Formal Hindi",
  again: "Ask me again", fresh: "New passage", dispute: "That is not what happened", badHindi: "This Hindi looks wrong", unclear: "This question was unclear", noted: "Noted. Thank you.",
  right: "That’s right this time. Keep going.", notYet: "This idea is worth another look. Reread the line from your passage or ask your teacher.",
  del: "Delete my data", delQ: "Delete everything stored for this session? This can’t be undone.", yes: "Yes, delete it", no: "Keep it",
  light: "Light mode", smaller: "Smaller text", bigger: "Larger text", notes: "Make Notes", download: "Download", close: "Close", reader: "Dyslexic reader", spacingLess: "Less line spacing", spacingMore: "More line spacing", scroll: "Auto-scroll", speak: "Speak", stop: "Stop", wordCount: "Words", sentences: "Sentences", minutes: "Minutes to read", send: "Send", summarise: "Summarise", quiz: "Take a Quiz", explain: "Explain", chooseLang: "Choose a language", paste: "Paste or type your text", correct: "Correct.", answerIs: "The answer is", copy: "Copy", copied: "Copied", tldr: "TL;DR", standard: "Standard", detailed: "Detailed", speed: "Scroll delay", slower: "Slower", faster: "Faster", chatTab: "Chat", text: "Text", contrast: "Contrast", language: "Language", failed: "Couldn’t reach Bodhi. Please try again.",
};
// TEACHER REVIEW: all Hindi strings
const hi: typeof en = {
  brand: "बोधि", hello: "नमस्ते, मैं बोधि हूँ", ask: "आज आप क्या पढ़ रहे हैं?",
  consentTitle: "शुरू करने से पहले", hiName: "नमस्ते", upload: "Photos और files जोड़ें", uploadSub: "Computer से upload करें", library: "Library से जोड़ें", librarySub: "अपनी files खोजें", add: "जोड़ें", dictate: "बोलकर लिखें", voice: "Voice mode", soon: "जल्द आ रहा है।", search: "Chats खोजें", side: "Sidebar खोलें या बंद करें", lib: "Library", moreNav: "और", pinned: "Pin किए हुए", recents: "हाल के", pin: "Pin करें", unpin: "Pin हटाएँ", student: "विद्यार्थी", font: "Dyslexic Mode (English)", noChats: "अभी कोई chat नहीं", thinking: "बोधि सोच रहा है", more: "और दिखाएँ", less: "कम दिखाएँ", expand: "बड़ा करें", shrink: "छोटा करें",
  consent: "बोधि आपका पहला नाम, एक random session ID, कौन से जवाब सही या गलत थे, आपको कितना समय लगा और आपने कौन से button दबाए, यह सब save करता है। सवाल बनाने और जाँचने के लिए आपका passage और जवाब Google की Gemini service को भेजे जाते हैं। कृपया निजी जानकारी न लिखें।",
  adult: "मेरी उम्र 18 साल या उससे ज़्यादा है। (ज़रूरी)", keep: "बोधि को बेहतर बनाने के लिए आप मेरे जवाबों का text भी save कर सकते हैं। (वैकल्पिक)", go: "आगे बढ़ें", next: "आगे", greet: "नमस्ते",
  name: "पहला नाम", passage: "Passage (English में)", answer: "आपका जवाब", askBtn: "मुझसे सवाल पूछें", check: "मेरा जवाब जाँचें", wait: "सोच रहा हूँ…",
  tooLong: "कृपया passage को 4000 characters तक छोटा करें।", sameQ: "वही सवाल, अब Hindi में।",
  unsure: "मुझे पक्का नहीं है कि यह explanation पूरी तरह सही है। अपनी textbook से मिला लें।",
  source: "आपके passage से", everyday: "आसान हिन्दी", formal: "औपचारिक हिन्दी",
  again: "फिर से पूछें", fresh: "नया passage", dispute: "ऐसा नहीं हुआ था", badHindi: "यह हिन्दी गलत लगती है", unclear: "सवाल साफ़ नहीं था", noted: "नोट कर लिया। धन्यवाद।",
  right: "इस बार सही है। ऐसे ही आगे बढ़ें।", notYet: "इस idea को एक बार और देखिए। अपने passage की line दोबारा पढ़ें या teacher से पूछें।",
  del: "मेरा data हटाएँ", delQ: "इस session का सारा data हटा दें? इसे वापस नहीं लाया जा सकता।", yes: "हाँ, हटाएँ", no: "रहने दें",
  light: "Light mode", smaller: "Text छोटा करें", bigger: "Text बड़ा करें", notes: "Notes बनाएँ", download: "Download करें", close: "बंद करें", reader: "Dyslexic reader", spacingLess: "Line spacing कम करें", spacingMore: "Line spacing बढ़ाएँ", scroll: "Auto-scroll", speak: "सुनें", stop: "रोकें", wordCount: "शब्द", sentences: "वाक्य", minutes: "पढ़ने के मिनट", send: "भेजें", summarise: "सारांश", quiz: "Quiz लें", explain: "समझाएँ", chooseLang: "भाषा चुनें", paste: "अपना text यहाँ लिखें या paste करें", correct: "सही।", answerIs: "सही जवाब है", copy: "Copy करें", copied: "Copy हो गया", tldr: "TL;DR", standard: "Standard", detailed: "विस्तार से", speed: "Scroll delay", slower: "धीरे", faster: "तेज़", chatTab: "Chat", text: "Text", contrast: "Contrast", language: "भाषा", failed: "बोधि से संपर्क नहीं हो पाया। फिर से कोशिश करें।",
};
export const strings = { en, hi };
