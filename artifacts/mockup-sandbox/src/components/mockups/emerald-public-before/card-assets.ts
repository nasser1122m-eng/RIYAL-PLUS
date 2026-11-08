const cardImageFiles: Record<string, string> = {
  "بطاقة الراجحي كاش باك بلاتينيوم": "alrajhi-cashback-platinum.png",
  "بطاقة الراجحي السفر سيجنتشر": "alrajhi-travel-signature.png",
  "بطاقة ساب كاش باك بلاتينيوم": "sab-cashback-platinum.jpg",
  "بطاقة العربي للسفر سيجنتشر": "anb-travel-signature.png",
  "بطاقة الفرنسي جنى بلاتينيوم": "bsf-jana-platinum.png",
};

export function getCardImage(cardName: string): string | undefined {
  const fileName = cardImageFiles[cardName];
  if (!fileName) return undefined;
  return new URL(`./assets/cards/${fileName}`, import.meta.url).href;
}
