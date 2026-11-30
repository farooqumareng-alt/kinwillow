import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logActivity } from "../src/lib/activity";

function stubClient(rpc: unknown) {
  return { rpc } as unknown as SupabaseClient;
}

describe("logActivity", () => {
  it("writes through append_audit with the export route's parameter shape", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "id", error: null });
    await logActivity(stubClient(rpc), "household-1", "user-1", "inventory.item_added", "inventory_item", "item-1");
    expect(rpc).toHaveBeenCalledWith("append_audit", {
      p_household: "household-1",
      p_actor: "user-1",
      p_action: "inventory.item_added",
      p_entity: "inventory_item",
      p_entity_id: "item-1",
    });
  });

  it("defaults entity fields to null and allows a null (system) actor", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "id", error: null });
    await logActivity(stubClient(rpc), "household-1", null, "billing.plan_changed");
    expect(rpc).toHaveBeenCalledWith("append_audit", {
      p_household: "household-1",
      p_actor: null,
      p_action: "billing.plan_changed",
      p_entity: null,
      p_entity_id: null,
    });
  });

  it("never throws when the write fails", async () => {
    const rpc = vi.fn().mockRejectedValue(new Error("db down"));
    await expect(logActivity(stubClient(rpc), "household-1", "user-1", "auth.signed_in")).resolves.toBeUndefined();
  });

  it("does nothing without a household or an action", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    await logActivity(stubClient(rpc), "", "user-1", "auth.signed_in");
    expect(rpc).not.toHaveBeenCalled();
  });
});
