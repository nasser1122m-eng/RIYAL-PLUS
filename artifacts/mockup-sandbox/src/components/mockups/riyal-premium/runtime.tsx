import { useState, type AnchorHTMLAttributes, type ReactNode } from "react";

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
};

export function Link({ href, onClick, ...props }: LinkProps) {
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    />
  );
}

export function useLocation(): [string, (path: string) => void] {
  return ["/", () => undefined];
}

export function useAuth() {
  return { isSignedIn: false };
}

export function useUser() {
  return {
    user: undefined as
      | { imageUrl?: string; firstName?: string }
      | undefined,
  };
}

export function useClerk() {
  return { signOut: async (_options?: { redirectUrl?: string }) => undefined };
}

export function SignInButton({ children }: { children: ReactNode }) {
  return children;
}

export function Sheet({
  open,
  children,
}: {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return open ? children : null;
}

export function SheetContent({
  children,
  side: _side,
  className,
}: {
  children: ReactNode;
  side?: "left" | "right";
  className?: string;
}) {
  return (
    <aside className={className} role="dialog">
      {children}
    </aside>
  );
}

export function Avatar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={className}>{children}</span>;
}

export function AvatarImage({
  src,
}: {
  src?: string;
}) {
  return src ? <img src={src} alt="" /> : null;
}

export function AvatarFallback({ children }: { children: ReactNode }) {
  return <span>{children}</span>;
}

export function useDisclosure(initial = false) {
  return useState(initial);
}