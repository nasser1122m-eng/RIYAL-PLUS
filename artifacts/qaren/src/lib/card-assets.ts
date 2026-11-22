/** Public card artwork comes only from the URL saved in the admin card record. */
export function getCardImage(_cardName: string, imageUrl?: string | null): string | undefined {
  return imageUrl?.trim() || undefined;
}

/**
 * The smaller copy of an official card picture (22 Nov 2026): a WebP 860 px wide kept beside the original in w860/,
 * made by scripts/make-card-renditions.py. Only a picture in the site's own official folder has one; any other
 * address gives null, and the caller draws the original. A picture added after the copies were made has none yet,
 * so whoever asks for the copy falls back to the original when it does not load.
 */
export function smallCardPicture(imageUrl?: string | null): string | null {
  const m = /^(.*\/assets\/cards\/official\/)([^/?#]+\.(?:png|jpe?g))$/i.exec(imageUrl?.trim() ?? "");
  return m ? `${m[1]}w860/${m[2]}.webp` : null;
}

