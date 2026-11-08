import { banksTable } from "@workspace/db";

import { DEMO_SOURCE } from "./helpers";

type InsertBank = typeof banksTable.$inferInsert;

const base = { source: DEMO_SOURCE };

export const banks: InsertBank[] = [
  { slug: "alrajhi", nameAr: "مصرف الراجحي", nameEn: "Al Rajhi Bank", shortNameAr: "الراجحي", brandColor: "#1B4D8E", isIslamic: true, website: "https://www.alrajhibank.com.sa", ...base },
  { slug: "snb", nameAr: "البنك الأهلي السعودي", nameEn: "Saudi National Bank", shortNameAr: "الأهلي", brandColor: "#0B6E4F", isIslamic: false, website: "https://www.alahli.com", ...base },
  { slug: "riyad", nameAr: "بنك الرياض", nameEn: "Riyad Bank", shortNameAr: "الرياض", brandColor: "#1F2A5A", isIslamic: false, website: "https://www.riyadbank.com", ...base },
  { slug: "sab", nameAr: "البنك السعودي الأول", nameEn: "Saudi Awwal Bank (SAB)", shortNameAr: "ساب", brandColor: "#B4121B", isIslamic: false, website: "https://www.sab.com", ...base },
  { slug: "albilad", nameAr: "بنك البلاد", nameEn: "Bank Albilad", shortNameAr: "البلاد", brandColor: "#B2652F", isIslamic: true, website: "https://www.bankalbilad.com", ...base },
  { slug: "alinma", nameAr: "مصرف الإنماء", nameEn: "Alinma Bank", shortNameAr: "الإنماء", brandColor: "#4E2A84", isIslamic: true, website: "https://www.alinma.com", ...base },
  { slug: "anb", nameAr: "البنك العربي الوطني", nameEn: "Arab National Bank", shortNameAr: "العربي", brandColor: "#0E7C86", isIslamic: false, website: "https://www.anb.com.sa", ...base },
  { slug: "bsf", nameAr: "البنك السعودي الفرنسي", nameEn: "Banque Saudi Fransi", shortNameAr: "الفرنسي", brandColor: "#2B3A67", isIslamic: false, website: "https://www.alfransi.com.sa", ...base },
];
