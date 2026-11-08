/** Public card artwork comes only from the URL saved in the admin card record. */
export function getCardImage(_cardName: string, imageUrl?: string | null): string | undefined {
  return imageUrl?.trim() || undefined;
}
