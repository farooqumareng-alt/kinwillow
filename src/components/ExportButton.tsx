"use client";

import { useState } from "react";

// Download-my-export as a button with a pending state, not a bare link:
// while one export is being prepared the button is disabled, so a second
// click cannot fire a second request (each export is written to the
// activity log — a double click used to produce two entries for one
// action, and gave the user no sign anything was happening).
export default function ExportButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/export");
      if (!res.ok) throw new Error("export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "kinwillow-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("The export could not be prepared just now. Please try again in a moment.");
    }
    setBusy(false);
  }

  return (
    <>
      <button className="btn" type="button" onClick={download} disabled={busy}>
        {busy ? "Preparing your export…" : "Download my export"}
      </button>
      {error && (
        <div className="error sans" role="alert" style={{ marginTop: 10 }}>
          {error}
        </div>
      )}
    </>
  );
}
