import type { NextFunction, Request, Response } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, usersTable, type UserRow } from "@workspace/db";
import { HttpError } from "./http";

declare global {
  namespace Express {
    interface Request {
      currentUser?: UserRow;
    }
  }
}

/**
 * Resolve (and lazily provision) the local user for a Clerk session.
 * Configured owners are always admins; additional admins retain the role
 * explicitly granted to them by an owner in the local database.
 */
function configuredOwnerEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function loadClerkProfile(
  clerkId: string,
  req: Request,
): Promise<{ email: string; displayName: string }> {
  try {
    const clerkUser = await clerkClient.users.getUser(clerkId);
    const email =
      clerkUser.primaryEmailAddress?.emailAddress ??
      clerkUser.emailAddresses[0]?.emailAddress ??
      "";
    const displayName =
      [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
      clerkUser.username ||
      email.split("@")[0] ||
      "";
    return { email, displayName };
  } catch (err) {
    req.log.warn(
      { err },
      "Could not load Clerk profile; provisioning bare user",
    );
    return { email: "", displayName: "" };
  }
}

async function resolveUser(clerkId: string, req: Request): Promise<UserRow> {
  const ownerEmails = configuredOwnerEmails();
  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkId, clerkId))
    .limit(1);
  if (existing) {
    let email = existing.email;
    let displayName = existing.displayName;
    if (!email) {
      const profile = await loadClerkProfile(clerkId, req);
      email = profile.email;
      displayName = profile.displayName;
    }
    const configuredRole =
      email !== "" && ownerEmails.has(email.toLowerCase())
        ? "admin"
        : existing.role;
    if (
      existing.role !== configuredRole ||
      existing.email !== email ||
      existing.displayName !== displayName
    ) {
      const [updated] = await db
        .update(usersTable)
        .set({ email, displayName, role: configuredRole })
        .where(eq(usersTable.id, existing.id))
        .returning();
      if (!updated) throw new HttpError(500, "تعذر تحديث صلاحية الحساب");
      req.log.info(
        { userId: updated.id, role: updated.role },
        "Synchronized configured user role",
      );
      return updated;
    }
    return existing;
  }

  const { email, displayName } = await loadClerkProfile(clerkId, req);
  const isAdmin = email !== "" && ownerEmails.has(email.toLowerCase());

  const [created] = await db
    .insert(usersTable)
    .values({ clerkId, email, displayName, role: isAdmin ? "admin" : "user" })
    .onConflictDoNothing()
    .returning();
  if (created) {
    req.log.info(
      { userId: created.id, role: created.role },
      "Provisioned user",
    );
    return created;
  }
  // Raced with a concurrent request: read the winner.
  const [row] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.clerkId, clerkId))
    .limit(1);
  if (!row) throw new HttpError(500, "Failed to provision user");
  return row;
}

/** The signed-in person, or null (signed out, or sign-in not set up on this host). Never throws. */
export async function optionalUser(req: Request): Promise<UserRow | null> {
  try {
    const clerkId = getAuth(req)?.userId;
    return clerkId ? await resolveUser(clerkId, req) : null;
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const auth = getAuth(req);
    const clerkId = auth?.userId;
    if (!clerkId) {
      throw new HttpError(401, "يجب تسجيل الدخول أولاً");
    }
    req.currentUser = await resolveUser(clerkId, req);
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (configuredOwnerEmails().size === 0) {
    next(
      new HttpError(
        503,
        "إعداد الإدارة غير مكتمل: أضف بريد مشرف واحدًا على الأقل إلى ADMIN_EMAILS",
      ),
    );
    return;
  }
  await requireAuth(req, res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    if (req.currentUser?.role !== "admin") {
      next(new HttpError(403, "هذا الحساب لا يملك صلاحية المشرف"));
      return;
    }
    next();
  });
}

export function isConfiguredOwner(user: Pick<UserRow, "email">): boolean {
  return (
    user.email !== "" &&
    configuredOwnerEmails().has(user.email.trim().toLowerCase())
  );
}

export async function requireOwner(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireAdmin(req, res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    if (!req.currentUser || !isConfiguredOwner(req.currentUser)) {
      next(new HttpError(403, "هذه الصفحة متاحة لمالك المنصة فقط"));
      return;
    }
    next();
  });
}

export function currentUser(req: Request): UserRow {
  if (!req.currentUser) throw new HttpError(401, "Unauthorized");
  return req.currentUser;
}
