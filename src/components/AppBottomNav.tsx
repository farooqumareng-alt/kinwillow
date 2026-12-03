"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Icons: tiny inline SVGs so there is nothing to load.
const icon = (d: string) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const ICONS: Record<string, React.ReactNode> = {
  home: icon("M3 10.5L12 3l9 7.5M5 10v9a1 1 0 001 1h4v-5h4v5h4a1 1 0 001-1v-9"),
  vault: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18" />
      <path d="M9 4v6" />
    </svg>
  ),
  contacts: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M17 10l2 2 2-2" />
      <line x1="19" y1="6" x2="19" y2="12" />
    </svg>
  ),
  emergency: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2L3 7v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V7l-9-5z" />
      <line x1="12" y1="8" x2="12" y2="13" />
      <circle cx="12" cy="16" r="0.5" fill="currentColor" />
    </svg>
  ),
  more: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  ),
};

const TABS = [
  { href: "/app", label: "Home", icon: ICONS.home },
  { href: "/app/inventory", label: "Vault", icon: ICONS.vault },
  { href: "/app/contacts", label: "Contacts", icon: ICONS.contacts },
  { href: "/app/emergency", label: "Emergency", icon: ICONS.emergency },
];

const MORE_LINKS = [
  { href: "/app/setup/assistant", label: "AI setup assistant" },
  { href: "/app/setup", label: "Step-by-step setup" },
  { href: "/app/continuity", label: "Continuity Centre" },
  { href: "/app/helpers", label: "Helpers" },
  { href: "/app/review", label: "Annual review" },
  { href: "/app/activity", label: "Activity log" },
  { href: "/app/billing", label: "Billing" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/security", label: "Security" },
];

export default function AppBottomNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the sheet on navigation.
  useEffect(() => setOpen(false), [pathname]);

  // Is one of the "More" pages active?
  const moreActive = MORE_LINKS.some((l) => pathname.startsWith(l.href));

  return (
    <>
      {/* Slide-up sheet */}
      {open && (
        <div className="bottom-sheet-backdrop" onClick={() => setOpen(false)}>
          <nav
            className="bottom-sheet sans"
            aria-label="More pages"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bottom-sheet-handle" />
            {MORE_LINKS.map((l) => {
              const current = pathname.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={current ? "active" : ""}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {/* Bottom tab bar — only visible on mobile via CSS */}
      <nav className="app-bottom-nav sans" aria-label="App navigation">
        {TABS.map((t) => {
          const current = t.href === "/app" ? pathname === "/app" : pathname.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={current ? "page" : undefined}>
              {t.icon}
              <span>{t.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className={moreActive ? "active" : ""}
          aria-expanded={open}
          aria-label="More pages"
        >
          {ICONS.more}
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
