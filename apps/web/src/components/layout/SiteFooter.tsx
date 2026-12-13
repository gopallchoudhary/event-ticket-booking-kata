import { Ticket } from "lucide-react";
import { Link } from "react-router-dom";

/** Dark #101010 closing footer with 4->2->1 responsive grid adapted to Event Tickets. */
export function SiteFooter() {
  return (
    <footer className="bg-surface-dark py-16 text-on-dark">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-[16px] font-semibold tracking-tight text-on-dark"
            >
              <Ticket className="h-5 w-5" aria-hidden="true" />
              <span>Event Tickets</span>
            </Link>
            <p className="text-[14px] text-on-dark-soft">
              General-admission event discovery and deterministic seat ticketing
              with live capacity clarity.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-[13px] font-semibold tracking-wide text-on-dark uppercase">
              Explore
            </h2>
            <ul className="space-y-2 text-[14px] text-on-dark-soft">
              <li>
                <Link to="/events" className="hover:text-on-dark">
                  All active events
                </Link>
              </li>
              <li>
                <Link
                  to="/events?category=CONCERT"
                  className="hover:text-on-dark"
                >
                  Concerts
                </Link>
              </li>
              <li>
                <Link
                  to="/events?category=CONFERENCE"
                  className="hover:text-on-dark"
                >
                  Conferences
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-[13px] font-semibold tracking-wide text-on-dark uppercase">
              Account
            </h2>
            <ul className="space-y-2 text-[14px] text-on-dark-soft">
              <li>
                <Link to="/login" className="hover:text-on-dark">
                  Sign in
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-on-dark">
                  Create account
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-on-dark">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-[13px] font-semibold tracking-wide text-on-dark uppercase">
              Guarantees
            </h2>
            <ul className="space-y-2 text-[14px] text-on-dark-soft">
              <li>Zero-fee pricing display</li>
              <li>Atomic seat inventory</li>
              <li>HTTP-only session security</li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-8 text-[13px] text-on-dark-soft">
          <span>Event Tickets &mdash; General Admission System</span>
          <span className="text-code">UTC &amp; local schedule aware</span>
        </div>
      </div>
    </footer>
  );
}
