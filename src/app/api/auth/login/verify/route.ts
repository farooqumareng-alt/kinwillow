import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { createClient } from "@/lib/supabase/server";
import { hashLoginCode, hashEquals } from "@/lib/login-code";
import { markSessionVerified } from "@/lib/session";
import { logActivity } from "@/lib/activity";
import { clientIp, withinLimits, tooManyRequests, MINUTE } from "@/lib/rate-limit";

// Login step 2: verify the 6-digit code, then — and only then — establish
// the real session. A wrong code gets a deliberately generic error: the
// response never distinguishes "no code" from "wrong code". But when the
// submitted code IS one we issued (its hash matches a stored row), we can
// say honestly why it no longer works — superseded, expired, or already
// used. That reveals nothing to anyone who does not already hold a real
// code from the account's own inbox.
const GENERIC_CODE_ERROR = "That code didn't work — please request a new code and try again.";
const MAX_ATTEMPTS = 5;

export async function POST(req: Request) {
  try {
    const { email, password, code } = await req.json().catch(() => ({}));
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPassword = String(password || "");
    const cleanCode = String(code || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !cleanPassword || !/^\d{6}$/.test(cleanCode)) {
      return NextResponse.json({ ok: false, error: GENERIC_CODE_ERROR }, { status: 400 });
    }
    const allowed = await withinLimits([
      { action: "login-verify:ip", subject: clientIp(req), limit: 30, windowSeconds: 10 * MINUTE },
      { action: "login-verify:email", subject: cleanEmail, limit: 15, windowSeconds: 10 * MINUTE },
    ]);
    if (!allowed) return tooManyRequests("Too many attempts. Please wait ten minutes and sign in again.");
    const service = createServiceClient();
    const nowIso = new Date().toISOString();
    const { data: rows } = await service
      .from("login_codes")
      .select("id, code_hash, attempts")
      .eq("email", cleanEmail)
      .is("used_at", null)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(1);
    const row = rows?.[0];
    if (!row || !hashEquals(hashLoginCode(cleanCode, cleanEmail), row.code_hash)) {
      // Was this a real code we issued that has since stopped working? If
      // so, say which — and do not burn an attempt on the current code for
      // someone typing an old one.
      const { data: known } = await service
        .from("login_codes")
        .select("expires_at, used_at, superseded_at")
        .eq("email", cleanEmail)
        .eq("code_hash", hashLoginCode(cleanCode, cleanEmail))
        .order("created_at", { ascending: false })
        .limit(1);
      const knownRow = known?.[0];
      if (knownRow?.superseded_at) {
        return NextResponse.json(
          { ok: false, error: "That code was replaced by a newer one — please use the code from the most recent email." },
          { status: 400 }
        );
      }
      if (knownRow && knownRow.expires_at <= nowIso) {
        return NextResponse.json(
          { ok: false, error: "That code has expired — please sign in again to get a new code." },
          { status: 400 }
        );
      }
      if (knownRow?.used_at) {
        return NextResponse.json(
          { ok: false, error: "That code has already been used — please sign in again to get a new code." },
          { status: 400 }
        );
      }
      if (row) {
        const attempts = (row.attempts ?? 0) + 1;
        await service
          .from("login_codes")
          .update({
            attempts,
            ...(attempts >= MAX_ATTEMPTS ? { used_at: new Date().toISOString() } : {}),
          })
          .eq("id", row.id);
        if (attempts >= MAX_ATTEMPTS) {
          return NextResponse.json(
            { ok: false, error: "Too many wrong codes — please sign in again to get a new code." },
            { status: 429 }
          );
        }
      }
      return NextResponse.json({ ok: false, error: GENERIC_CODE_ERROR }, { status: 400 });
    }
    await service.from("login_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id);

    // Code verified — now establish the real session. signInWithPassword
    // re-checks the password, so a code alone can never open an account.
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: cleanPassword });
    if (error || !data.session) {
      return NextResponse.json({ ok: false, error: "Email or password is incorrect." }, { status: 401 });
    }
    // Only a session recorded here can read vault data (enforced by RLS).
    await markSessionVerified(data.session);

    // The activity log promises every important event; a sign-in is one.
    // Record it in each vault this account belongs to (for a helper's
    // sign-in, the owner's log shows it as someone with access signing in).
    const { data: memberships } = await service
      .from("household_members")
      .select("household_id")
      .eq("user_id", data.user.id);
    for (const m of memberships ?? []) {
      await logActivity(service, m.household_id as string, data.user.id, "auth.signed_in", "user", data.user.id);
    }

    // If an authenticator app is switched on, the sign-in is not finished yet.
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const mfaRequired = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
    return NextResponse.json({ ok: true, mfa_required: mfaRequired });
  } catch {
    return NextResponse.json({ ok: false, error: "Something went wrong." }, { status: 500 });
  }
}
