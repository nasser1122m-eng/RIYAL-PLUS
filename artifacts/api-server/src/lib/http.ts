import type { ErrorRequestHandler, Request } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const notFound = (what: string): HttpError =>
  new HttpError(404, `${what} not found`);

/** Express 5 may hand back string[] for repeated params; take the first. */
export function paramString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function paramInt(req: Request, name: string): number {
  const raw = paramString(req.params[name] as string | string[] | undefined);
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) throw new HttpError(400, `Invalid ${name}`);
  return n;
}

/** Parse a comma-separated id list ("1,2,3") into a bounded, de-duplicated array. */
export function parseIdList(raw: unknown, max: number): number[] {
  const text = typeof raw === "string" ? raw : "";
  const ids = text
    .split(",")
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(ids)).slice(0, max);
}

/**
 * Prepare req.query for the generated Zod schemas: zod.coerce.boolean()
 * treats the string "false" as true, so booleans are converted up front, and
 * empty strings (cleared filters) are dropped so optional fields stay unset.
 */
export function cleanQuery(query: Request["query"]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(query)) {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value == null || value === "") continue;
    if (value === "true") out[key] = true;
    else if (value === "false") out[key] = false;
    else out[key] = value;
  }
  return out;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: err.issues
        .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
        .join("; "),
    });
    return;
  }
  req.log.error({ err }, "Unhandled error");
  res.status(500).json({ error: "Internal server error" });
};
