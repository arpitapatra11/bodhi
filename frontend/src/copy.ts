import type { Verdict } from "./types";

export const FORBIDDEN_PHRASES = ["bad at english", "weak in english", "poor english"];

// TEACHER REVIEW
export const verdictCopy: Record<Verdict, { titleEn: string; bodyEn: string; titleHi: string; bodyHi: string }> = {
  understood: {
    titleEn: "You’ve got this idea", bodyEn: "You answered the English question correctly.",
    titleHi: "आपको यह idea समझ आ गया है", bodyHi: "आपने English वाले सवाल का सही जवाब दिया।",
  },
  language_gap: {
    titleEn: "You know the idea. Learn these words next.", bodyEn: "Your Hindi answer was right. The English wording got in the way.",
    titleHi: "Idea आपको पता है, अब ये शब्द सीखिए", bodyHi: "Hindi में आपका जवाब सही था। रुकावट English के शब्दों में थी।",
  },
  concept_gap: {
    titleEn: "Let’s try this idea another way", bodyEn: "It was tricky in both languages, so here is a fresh explanation.",
    titleHi: "इस idea को दूसरे तरीके से देखते हैं", bodyHi: "दोनों भाषाओं में यह मुश्किल लगा, इसलिए एक नया explanation पढ़िए।",
  },
};
