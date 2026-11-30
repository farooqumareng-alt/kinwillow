import type { SupabaseClient } from "@supabase/supabase-js";

// The one way to write to the activity log.
//
// Events live in the hash-chained audit_log table and are written only
// through the append_audit RPC (the same call the export route has always
// made: p_household, p_actor, p_action, p_entity, p_entity_id). Before this
// helper existed, writes were scattered and most mutations never logged at
// all — while the Activity page promised "every important event".
//
// Logging is best-effort by design: a failed log write must never break
// the action it describes, so errors are swallowed here rather than at
// every call site.
export async function logActivity(
  client: SupabaseClient,
  householdId: string,
  actor: string | null,
  action: string,
  entity?: string | null,
  entityId?: string | null
): Promise<void> {
  if (!householdId || !action) return;
  try {
    await client.rpc("append_audit", {
      p_household: householdId,
      p_actor: actor,
      p_action: action,
      p_entity: entity ?? null,
      p_entity_id: entityId ?? null,
    });
  } catch {
    // Deliberately ignored — see the note above.
  }
}
