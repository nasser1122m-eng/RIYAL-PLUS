import type { SpendCategory } from "@workspace/api-client-react";
import { DEFAULT_SALARY as SHARED_SALARY, DEFAULT_SPEND as SHARED_SPEND } from "@workspace/loyalty-rules";

/**
 * Facts shared by every «إنفاقك» calculator (best card, wallet planner): the
 * starting figures and the slider limits. They live apart from the form so
 * pure helpers (such as the wallet link codec) can use them without React.
 * The default figures live in the shared rules package because the API's
 * card points use the same default spending.
 */
export const DEFAULT_SALARY = SHARED_SALARY;
export const SALARY_MAX = 100_000;
/**
 * Sent as the salary while the site does not ask for it (SALARY_QUESTIONS off in lib/features.ts): high enough that
 * the engine leaves no card out, and marks none, for its minimum salary.
 */
export const SALARY_NOT_ASKED = 1_000_000;
export const CATEGORY_MAX = 20_000;

export const DEFAULT_SPEND: Record<SpendCategory, number> = SHARED_SPEND;

export const SPEND_CATEGORIES = Object.keys(DEFAULT_SPEND) as SpendCategory[];
export const PRIMARY_CATEGORIES: SpendCategory[] = ["dining", "groceries"];
export const SECONDARY_CATEGORIES = SPEND_CATEGORIES.filter((c) => !PRIMARY_CATEGORIES.includes(c));
