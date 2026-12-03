"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOutButton from "@/components/SignOutButton";

// A compact top bar for the vault on mobile. In standalone mode (installed
// PWA or TWA) this replaces the full site header. In a browser it sits
// below the site header as a secondary bar.
//
// Desktop: hidden (the sidebar shows the household name).

const TITLES: Record<string, string> = {
  "/app": "Dashboard",
  "/app/setup/assistant": "Setup assistant",
  "/app/setup": "Guided setup",
  "/app/inventory": "Vault",
  "/app/continuity": "Continuity Centre",
  "/app/contacts": "Contacts",
  "/app/helpers": "Helpers",
  "/app/emergency": "Emergency",
  "/app/review": "Annual review",
  "/app/activity": "Activity",
  "/app/billing": "Billing",
  "/app/settings": "Settings",
  "/app/security": "Security",
};

export default function AppHeader() {
  const pathname = usePathname();
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: minimal-ui)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  }, []);

  const title =
    Object.entries(TITLES)
      .reverse()
      .find(([href]) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href)))?.[1] ??
    "KinWillow";

  return (
    <header className="app-header sans">
      <Link href="/app" className="app-header-logo" aria-label="Dashboard">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-symbol.png" alt="" width="28" height="28" />
      </Link>
      <span className="app-header-title">{title}</span>
      {standalone && (
        <span className="app-header-actions">
          <SignOutButton />
        </span>
      )}
    </header>
  );
}
