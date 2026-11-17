export function formatSAR(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(n)} ريال`;
}

export function formatPercent(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(n)}%`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(iso));
  } catch (e) {
    return iso;
  }
}

/** «15 نوفمبر»: day and Gregorian month name, no year — for tight rows where the year is implied. */
export function formatDayMonth(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { month: 'long', day: 'numeric' }).format(new Date(iso));
  } catch (e) {
    return iso;
  }
}

/** «أكتوبر 2026»: Gregorian month name and year with Latin digits. */
export function formatMonthYear(date: Date): string {
  return new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { year: 'numeric', month: 'long' }).format(date);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).format(new Date(iso));
  } catch (e) {
    return iso;
  }
}

export function formatRelativeExpiry(daysLeft: number | null | undefined): string {
  if (daysLeft === null || daysLeft === undefined) return '';
  if (daysLeft < 0) return 'انتهى';
  if (daysLeft === 0) return 'ينتهي اليوم';
  if (daysLeft === 1) return 'ينتهي غداً';
  if (daysLeft === 2) return 'ينتهي خلال يومين';
  if (daysLeft <= 10) return `ينتهي خلال ${daysLeft} أيام`;
  return `ينتهي خلال ${daysLeft} يوماً`;
}

/** Minimum investment: 0 means no minimum, null means the platform has not published one. */
export function formatMinInvestment(n: number | null | undefined): string {
  if (n === null || n === undefined) return 'غير معلن';
  if (n === 0) return 'بدون حد أدنى';
  return formatSAR(n);
}

/** Counted noun with Arabic number agreement: forms = [1, 2, 3–10, 11+], e.g. ["بنك واحد", "بنكين", "بنوك", "بنكاً"]. */
export function formatCountAr(n: number, forms: readonly [string, string, string, string]): string {
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  return `${formatNumber(n)} ${n % 100 >= 3 && n % 100 <= 10 ? forms[2] : forms[3]}`;
}
