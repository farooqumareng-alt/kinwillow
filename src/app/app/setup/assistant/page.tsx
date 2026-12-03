"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { getMyHousehold, type HouseholdInfo } from "@/lib/household";
import { createClient } from "@/lib/supabase/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SpeechRec = any;

type CreatedItem = { id: string; title: string; category: string; section: number };
type UploadedDoc = { id: string; file_name: string };
type Message = { role: "user" | "assistant"; content: string; items?: CreatedItem[]; docs?: UploadedDoc[] };

async function sha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const WELCOME =
  "Hi! I’m your setup assistant. Instead of filling out forms, just tell me about your life — your family, accounts, documents — and I’ll organize everything into your vault.\n\nType a message or tap the microphone to speak. Ready when you are!";

export default function SetupAssistant() {
  const [household, setHousehold] = useState<HouseholdInfo | null>(null);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: WELCOME }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [micError, setMicError] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recRef = useRef<SpeechRec>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getMyHousehold().then((h) => h && setHousehold(h));
    setHasMic(!!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading || !household) return;

    if (listening) {
      recRef.current?.stop();
      setListening(false);
    }

    setInput("");
    setMicError("");
    if (inputRef.current) inputRef.current.style.height = "auto";

    const userMsg: Message = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    const apiMessages = [...messages.slice(1), userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages, household_id: household.id }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Connection failed" }));
        setMessages((p) => [...p, { role: "assistant", content: err.error || "Something went wrong." }]);
        setLoading(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let assistantText = "";
      let items: CreatedItem[] = [];
      let buffer = "";

      setMessages((p) => [...p, { role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const ev = JSON.parse(line.slice(6));
            if (ev.t === "d") {
              assistantText += ev.d;
              setMessages((p) => {
                const u = [...p];
                u[u.length - 1] = { ...u[u.length - 1], content: assistantText };
                return u;
              });
            } else if (ev.t === "items") {
              items = ev.d;
              setTotalItems((n) => n + items.length);
            } else if (ev.t === "done") {
              setMessages((p) => {
                const u = [...p];
                u[u.length - 1] = { ...u[u.length - 1], items: items.length > 0 ? items : undefined };
                return u;
              });
            } else if (ev.t === "error") {
              assistantText += ev.d;
              setMessages((p) => {
                const u = [...p];
                u[u.length - 1] = { ...u[u.length - 1], content: assistantText || ev.d };
                return u;
              });
            }
          } catch {
            /* skip malformed */
          }
        }
      }
    } catch {
      setMessages((p) => [...p, { role: "assistant", content: "Sorry, I couldn’t connect. Please try again." }]);
    } finally {
      setLoading(false);
    }
  }, [input, loading, household, messages, listening]);

  const toggleVoice = useCallback(async () => {
    setMicError("");
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setMicError("Voice input isn’t supported in this browser. Please type instead.");
      return;
    }

    // Explicitly request mic permission first — Chrome Custom Tabs and
    // standalone PWAs won't show the prompt from SpeechRecognition alone.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setMicError("Microphone access denied. Allow it in your browser settings, or type instead.");
      return;
    }

    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (e: any) => {
        let t = "";
        for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
        setInput(t);
      };
      rec.onend = () => setListening(false);
      rec.onerror = (e: any) => {
        setListening(false);
        if (e.error !== "no-speech" && e.error !== "aborted") {
          setMicError("Voice input had a problem. Try again or type instead.");
        }
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setMicError("Could not start voice input. Please type instead.");
    }
  }, [listening]);

  const handleFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !household) return;
    setLoading(true);
    setMicError("");
    try {
      const supabase = createClient();
      const hash = await sha256Hex(file);
      const docId = crypto.randomUUID();
      const safeName = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${household.id}/${docId}-${safeName}`;
      const up = await supabase.storage.from("documents").upload(path, file, { upsert: false });
      if (up.error) throw new Error(up.error.message);
      const { error } = await supabase.from("documents").insert({
        id: docId,
        household_id: household.id,
        item_id: null,
        storage_path: path,
        file_name: file.name,
        mime: file.type || null,
        size_bytes: file.size,
        sha256: hash,
      });
      if (error) {
        await supabase.storage.from("documents").remove([path]);
        throw new Error(error.message);
      }
      setMessages((p) => [
        ...p,
        { role: "user", content: `I uploaded a document: ${file.name}`, docs: [{ id: docId, file_name: file.name }] },
      ]);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    }
    setLoading(false);
    if (fileRef.current) fileRef.current.value = "";
  }, [household]);

  if (!household) return <main><p className="muted sans" style={{ padding: 24 }}>Loading your vault…</p></main>;

  return (
    <main className="chat-page">
      <div className="chat-messages" role="log" aria-label="Chat">
        {messages.map((m, i) => (
          <div key={i} className={`chat-bubble chat-bubble--${m.role} sans`}>
            <div className="chat-text">{m.content || <Dots />}</div>
            {m.docs && m.docs.length > 0 && (
              <div className="chat-doc-badge">
                <CameraIcon /> {m.docs.map((d) => d.file_name).join(", ")}
              </div>
            )}
            {m.items && m.items.length > 0 && (
              <div className="chat-items-saved">
                <strong>Saved to your vault:</strong>
                {m.items.map((it) => (
                  <div key={it.id} className="chat-item-row">{"✓"} {it.title}</div>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && messages[messages.length - 1]?.content !== "" && (
          <div className="chat-bubble chat-bubble--assistant sans"><Dots /></div>
        )}
        <div ref={chatEndRef} />
      </div>

      {micError && (
        <p className="chat-mic-error sans">{micError}</p>
      )}

      <form
        className="chat-input-area sans"
        onSubmit={(e) => { e.preventDefault(); send(); }}
      >
        <textarea
          ref={inputRef}
          className="chat-input"
          rows={1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
          }}
          placeholder="Type or speak…"
          disabled={loading}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*,.pdf"
          onChange={handleFile}
          style={{ display: "none" }}
          aria-label="Take a photo or upload a document"
        />
        <button
          type="button"
          className="chat-mic"
          onClick={() => fileRef.current?.click()}
          disabled={loading}
          aria-label="Take a photo or upload a document"
        >
          <CameraIcon />
        </button>
        {hasMic && (
          <button
            type="button"
            className={`chat-mic${listening ? " recording" : ""}`}
            onClick={toggleVoice}
            aria-label={listening ? "Stop recording" : "Start voice input"}
          >
            {listening ? <StopIcon /> : <MicIcon />}
          </button>
        )}
        <button type="submit" className="chat-send" disabled={!input.trim() || loading} aria-label="Send">
          <SendIcon />
        </button>
      </form>

      <div className="chat-footer sans">
        {totalItems > 0 && (
          <span className="chat-progress">{totalItems} item{totalItems === 1 ? "" : "s"} saved this session</span>
        )}
        <Link href="/app/setup" className="chat-alt-link">Switch to step-by-step setup</Link>
      </div>
    </main>
  );
}

function Dots() {
  return <span className="chat-typing" aria-label="Thinking"><span /><span /><span /></span>;
}

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 1a4 4 0 00-4 4v7a4 4 0 008 0V5a4 4 0 00-4-4z" />
      <path d="M19 10v2a7 7 0 01-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M2 21l21-9L2 3v7l15 2-15 2v7z" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}
