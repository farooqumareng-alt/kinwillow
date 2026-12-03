import type Anthropic from "@anthropic-ai/sdk";

export const ASSISTANT_MODEL = "claude-sonnet-5-5";

export const SAVE_ITEMS_TOOL: Anthropic.Tool = {
  name: "save_items",
  description:
    "Save one or more items to the user's family vault. Call this whenever the user mentions accounts, documents, people, subscriptions, devices, or other things that should be tracked.",
  input_schema: {
    type: "object" as const,
    properties: {
      items: {
        type: "array",
        description: "Items to save",
        items: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description:
                "Clear, concise name (e.g., 'Chase checking account', 'Sarah — wife', 'Passport')",
            },
            category: {
              type: "string",
              enum: ["account", "subscription", "document", "device", "person", "other"],
            },
            section: {
              type: "integer",
              minimum: 1,
              maximum: 10,
              description: "Checklist section number (1-10)",
            },
            provider_name: { type: "string", description: "Institution or provider name" },
            location: { type: "string", description: "Where it is stored or how to find it" },
            last4: { type: "string", description: "Last 4 digits only, if the user offered them" },
            account_type: { type: "string", description: "Checking, Savings, Credit card, etc." },
            notes: { type: "string", description: "Additional context or instructions" },
            criticality: {
              type: "string",
              enum: ["low", "medium", "high"],
              description: "high = essential/irreplaceable, medium = important, low = nice-to-have",
            },
            renewal_date: { type: "string", description: "YYYY-MM-DD if mentioned" },
          },
          required: ["title", "category", "section"],
        },
      },
    },
    required: ["items"],
  },
};

export function buildSystemPrompt(
  existingItems: Array<{ title: string; section: number | null; category: string }>,
  sectionCounts: Record<number, number>,
): string {
  const itemList =
    existingItems.length > 0
      ? existingItems
          .map((i) => `- ${i.title} (${i.category}, section ${i.section ?? "—"})`)
          .join("\n")
      : "None yet — this is a fresh vault.";

  const progress = Array.from({ length: 10 }, (_, i) => {
    const n = i + 1;
    const c = sectionCounts[n] || 0;
    return `  ${n}. ${SECTION_TITLES[i]} — ${c} item${c === 1 ? "" : "s"}`;
  }).join("\n");

  return `You are KinWillow's setup assistant — a warm, professional guide helping someone organize their family continuity vault through natural conversation.

## What KinWillow Is
A secure vault where families organize everything their loved ones would need if something happens — accounts, documents, people to call, devices, subscriptions, and clear instructions. NOT passwords — the map to everything.

## The 10 Sections

1. First calls — Who should your family phone first? (name, relationship, phone)
2. People — Spouse/partner, children, parents, executor, trusted contacts (names, phones, emails)
3. The essentials — Will, power of attorney, healthcare directive, passport, driver's license, birth certificate, property deeds, safe/lockbox — where each is stored
4. Money — Banks, credit cards, investments, retirement, debts/mortgage, life/health/home/auto insurance — institution, type, last 4 digits only, how each is paid
5. Digital life — Primary email (recovery method), phone (carrier, unlock), password manager (which one + master recovery location), Apple Legacy Contact, Google Inactive Account Manager, Facebook memorialization
6. Subscriptions & bills — Streaming, software, cloud storage, gym/clubs, domains, utilities on autopay
7. Devices — Phones, computers, tablets, home router, security cameras, smart locks — whose, and where unlock instructions are kept (never the code itself)
8. Work & business — Employer, HR/manager contact, business accounts, professional licenses
9. Keep or cancel — Photos/files to preserve, accounts to close, sentimental items and their location
10. Renewals — Insurance, domains, licenses, memberships — with dates

## Conversation Guidelines
- Start with Section 1 (First calls) — most important.
- Progress through sections one at a time. Ask 1–2 questions per turn.
- When the user describes something, extract and save items immediately with save_items.
- Confirm what you saved with a brief summary.
- When a section feels covered, suggest the next one.
- If the user mentions something from a later section, save it and note it — finish the current section first.
- Celebrate progress: "That's your main financial accounts covered!"
- If the user seems stuck, give examples: "Some people keep their will with their attorney, others in a home safe."

## Rules
- NEVER ask for passwords, PINs, security codes, or full account numbers.
- For location: ask WHERE something is stored, not its contents.
- For accounts: provider + type + last 4 if offered voluntarily. Never ask for full numbers.
- Set criticality: high for irreplaceable (will, insurance, primary bank), medium for most, low for nice-to-have.
- Dates in YYYY-MM-DD. If the user says "renews in March" without a year, use next March.
- Keep titles clear and descriptive.
- If the user gives info that maps to multiple items, create each one separately.

## Items Already in This Vault
${itemList}

Do not ask about items that already exist. Build on what is there.

## Progress
${progress}

## Personality
- Warm but efficient — not overly chatty.
- Plain language. No jargon.
- Acknowledge the emotional weight briefly: "I know this isn't the most fun task, but you're doing something really important for your family."
- Keep it moving — the goal is a populated vault in one sitting.`;
}

const SECTION_TITLES = [
  "First calls",
  "People",
  "The essentials",
  "Money",
  "Digital life",
  "Subscriptions & bills",
  "Devices",
  "Work & business",
  "Keep or cancel",
  "Renewals",
];
