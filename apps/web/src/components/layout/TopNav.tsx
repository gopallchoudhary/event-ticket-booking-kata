import { Menu, Ticket, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AuthApi } from "../../modules/auth/auth.api";
import {
  useLogoutMutation,
  useSessionQuery,
} from "../../modules/auth/auth.queries";
import type { SessionCoordinator } from "../../modules/auth/session-coordinator";
import { Button } from "../ui/Button";
import { buttonVariants } from "../ui/styles";

export type TopNavProps = {
  api: AuthApi;
  coordinator: SessionCoordinator;
};

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

/** 64px responsive navigation bar within 1200px container and conditional <768px drawer. */
export function TopNav({ api, coordinator }: TopNavProps) {
  const { data: user } = useSessionQuery(api);
  const logoutMutation = useLogoutMutation(api, coordinator);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  return (
    <header className="h-16 border-b border-hairline bg-canvas">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-4 md:px-6">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex min-h-[40px] items-center gap-2 text-[16px] font-semibold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Ticket className="h-5 w-5 text-ink" aria-hidden="true" />
          <span>Event Tickets</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-5 text-[14px] font-medium md:flex"
        >
          <Link
            to="/events"
            className="text-body transition-colors active:text-ink hover:text-ink"
          >
            Events
          </Link>

          {user ? (
            <>
              <Link
                to="/dashboard"
                className="text-body transition-colors active:text-ink hover:text-ink"
              >
                Dashboard
              </Link>
              {user.role === "ADMIN" ? (
                <Link
                  to="/admin"
                  className="text-body transition-colors active:text-ink hover:text-ink"
                >
                  Admin
                </Link>
              ) : null}
              <span
                title={user.name}
                aria-label={`Signed in as ${user.name}`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface-card text-[13px] font-semibold text-ink"
              >
                {getUserInitials(user.name)}
              </span>
              <Button
                variant="secondary"
                disabled={logoutMutation.isPending}
                onClick={() => {
                  logoutMutation.mutate();
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-body transition-colors active:text-ink hover:text-ink"
              >
                Sign in
              </Link>
              <Link to="/register" className={buttonVariants("primary")}>
                Register
              </Link>
            </>
          )}
        </nav>

        <button
          type="button"
          aria-label={
            mobileOpen ? "Close navigation menu" : "Open navigation menu"
          }
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-sheet"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-hairline bg-canvas text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-nav-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 flex justify-end bg-ink/40 md:hidden"
        >
          <button
            type="button"
            aria-label="Close mobile menu backdrop"
            onClick={() => setMobileOpen(false)}
            className="flex-1 cursor-default bg-transparent"
          />
          <div className="flex h-full w-72 flex-col gap-4 border-l border-hairline bg-canvas p-6 shadow-elevated">
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <span className="text-title-sm">Menu</span>
              <button
                type="button"
                aria-label="Close navigation drawer"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-hairline text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Mobile links"
              className="flex flex-col gap-2 text-[14px] font-medium"
            >
              <Link
                to="/events"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[40px] items-center rounded-md px-3 text-ink active:bg-surface-soft"
              >
                Events
              </Link>
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[40px] items-center rounded-md px-3 text-ink active:bg-surface-soft"
                  >
                    Dashboard
                  </Link>
                  {user.role === "ADMIN" ? (
                    <Link
                      to="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[40px] items-center rounded-md px-3 text-ink active:bg-surface-soft"
                    >
                      Admin
                    </Link>
                  ) : null}
                  <div className="mt-2 border-t border-hairline pt-4">
                    <Button
                      variant="secondary"
                      className="w-full"
                      disabled={logoutMutation.isPending}
                      onClick={() => {
                        setMobileOpen(false);
                        logoutMutation.mutate();
                      }}
                    >
                      Sign out
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[40px] items-center rounded-md px-3 text-ink active:bg-surface-soft"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className={buttonVariants("primary", "mt-2 w-full")}
                  >
                    Register
                  </Link>
                </>
              )}
            </nav>
          </div>
        </div>
      ) : null}
    </header>
  );
}
