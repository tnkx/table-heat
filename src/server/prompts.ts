// Loads actor prompts and the judge prompt straight from docs/*.md so the
// docs stay the single source of truth. Code blocks are matched by heading.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PersonaId } from "../shared/personas.ts";

const docsDir = process.env.DOCS_DIR ?? join(process.cwd(), "docs");

function codeBlockAfter(md: string, heading: string): string {
  const at = md.indexOf(heading);
  if (at < 0) throw new Error(`Heading not found in docs: ${heading}`);
  const m = md.slice(at).match(/```[a-z]*\r?\n([\s\S]*?)```/);
  if (!m?.[1]) throw new Error(`No code block after: ${heading}`);
  return m[1].trim();
}

function bulletsAfter(md: string, heading: string): string {
  const at = md.indexOf(heading);
  const section = md.slice(at).split("\n## ")[0] ?? "";
  return section
    .split("\n")
    .filter((l) => l.startsWith("- "))
    .join("\n");
}

const personasMd = readFileSync(join(docsDir, "PERSONAS.md"), "utf8");
const scoringMd = readFileSync(join(docsDir, "SCORING.md"), "utf8");

const SHARED_RULES = bulletsAfter(personasMd, "## Shared actor rules");

const HEADINGS: Record<PersonaId, string> = {
  mamie_jeanne: "## Mamie Jeanne",
  papi_gerard: "## Papi Gérard",
  tatie_colette: "## Tatie Colette",
  oncle_marc: "## Oncle Marc",
  maman_sylvie: "## Maman Sylvie",
  cousin_lea: "## Cousin Léa",
  refund: "### Refund agent",
  cancellation: "### Cancellation agent",
  deposit: "### Deposit",
};

export function actorInstructions(id: PersonaId): string {
  const persona = codeBlockAfter(personasMd, HEADINGS[id]);
  return `${SHARED_RULES}\n\n${persona}\n\nStart the scene now with your opening line.`;
}

export const JUDGE_PROMPT = codeBlockAfter(scoringMd, "## Judge prompt");
export const LIVE_JUDGE_PROMPT = codeBlockAfter(scoringMd, "## Live judge");
