import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { ASSISTANT_MODEL, SAVE_ITEMS_TOOL, buildSystemPrompt } from "@/lib/assistant";

export const maxDuration = 60;

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey)
    return NextResponse.json(
      { error: "AI assistant is not configured yet. Add ANTHROPIC_API_KEY to your environment." },
      { status: 503 },
    );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await req.json();
  const messages: Array<{ role: "user" | "assistant"; content: string }> = body.messages;
  const householdId: string = body.household_id;

  if (!householdId || !Array.isArray(messages) || messages.length === 0)
    return NextResponse.json({ error: "Missing messages or household_id" }, { status: 400 });

  const { data: member } = await supabase
    .from("household_members")
    .select("grant_level")
    .eq("user_id", user.id)
    .eq("household_id", householdId)
    .single();

  if (!member) return NextResponse.json({ error: "Not a household member" }, { status: 403 });

  const { data: existing } = await supabase
    .from("inventory_items")
    .select("title, section, category")
    .eq("household_id", householdId)
    .eq("archived", false)
    .order("section", { ascending: true });

  const items = (existing ?? []) as Array<{ title: string; section: number | null; category: string }>;
  const sectionCounts: Record<number, number> = {};
  for (const it of items) {
    if (it.section) sectionCounts[it.section] = (sectionCounts[it.section] || 0) + 1;
  }

  const systemPrompt = buildSystemPrompt(items, sectionCounts);
  const anthropic = new Anthropic({ apiKey });

  const encoder = new TextEncoder();
  const sse = (data: unknown) => encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

  const readable = new ReadableStream({
    async start(controller) {
      try {
        const stream = anthropic.messages.stream({
          model: ASSISTANT_MODEL,
          max_tokens: 1024,
          system: systemPrompt,
          tools: [SAVE_ITEMS_TOOL],
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
        });

        stream.on("text", (text) => {
          controller.enqueue(sse({ t: "d", d: text }));
        });

        const msg = await stream.finalMessage();

        if (msg.stop_reason === "tool_use") {
          const toolCalls = msg.content.filter(
            (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
          );
          const created: Array<{ id: string; title: string; category: string; section: number }> = [];
          const toolResults: Anthropic.ToolResultBlockParam[] = [];

          for (const tc of toolCalls) {
            if (tc.name !== "save_items") continue;
            const inp = tc.input as { items: Array<Record<string, string | number | null>> };
            for (const item of inp.items) {
              const { data, error } = await supabase
                .from("inventory_items")
                .insert({
                  household_id: householdId,
                  title: item.title,
                  category: item.category,
                  section: item.section,
                  provider_name: item.provider_name || null,
                  location: item.location || null,
                  last4: typeof item.last4 === "string" ? item.last4.slice(0, 4) : null,
                  account_type: item.account_type || null,
                  notes: item.notes || null,
                  criticality: item.criticality || "medium",
                  renewal_date: item.renewal_date || null,
                })
                .select("id, title, category, section")
                .single();
              if (data) created.push(data as (typeof created)[number]);
              if (error && error.message.includes("free_item_limit"))
                controller.enqueue(
                  sse({ t: "d", d: "\n\n(You've reached the 25-item limit on the Free plan. Upgrade to add more.)" }),
                );
            }
            toolResults.push({
              type: "tool_result",
              tool_use_id: tc.id,
              content: created.length > 0
                ? `Saved ${created.length} item(s): ${created.map((c) => c.title).join(", ")}.`
                : "No items were saved (possible duplicate or limit reached).",
            });
          }

          if (created.length > 0) controller.enqueue(sse({ t: "items", d: created }));

          const stream2 = anthropic.messages.stream({
            model: ASSISTANT_MODEL,
            max_tokens: 1024,
            system: systemPrompt,
            tools: [SAVE_ITEMS_TOOL],
            messages: [
              ...(messages as Anthropic.MessageParam[]),
              { role: "assistant", content: msg.content } satisfies Anthropic.MessageParam,
              { role: "user", content: toolResults } satisfies Anthropic.MessageParam,
            ],
          });

          stream2.on("text", (text) => {
            controller.enqueue(sse({ t: "d", d: text }));
          });

          await stream2.finalMessage();
        }

        controller.enqueue(sse({ t: "done" }));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Something went wrong";
        controller.enqueue(sse({ t: "error", d: message }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
