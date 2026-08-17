import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type SdkApiOwner = "bot" | "sdk";

export interface SdkSearchResult {
  owner: SdkApiOwner;
  method: string;
  signature: string;
  description: string;
  section: string;
  source: string;
  line: number;
  score: number;
}

export interface SearchSdkOptions {
  repoRoot?: string;
  limit?: number;
}

const DEFAULT_LIMIT = 5;
const STOP_WORDS = new Set([
  "a", "an", "and", "api", "do", "for", "high", "how", "i", "in", "is", "it",
  "level", "low", "of", "on", "the", "to", "use", "using", "what", "with",
]);

const INTENTS = {
  movement: {
    aliases: [
      "walk", "move", "navigate", "navigation", "coordinate", "destination", "path", "pathfind",
    ],
    preferredOwner: "bot",
    preferredMethods: ["walkTo"],
  },
  woodcutting: {
    aliases: ["woodcut", "woodcutting", "chop", "tree", "logs"],
    preferredOwner: "bot",
    preferredMethods: ["chopTree"],
  },
  fishing: {
    aliases: ["fish", "fishing", "net", "bait", "harpoon", "fishing spot"],
    preferredOwner: "bot",
  },
  mining: {
    aliases: ["mine", "mining", "rock", "ore"],
    preferredOwner: "bot",
  },
  banking: {
    aliases: ["bank", "deposit", "withdraw"],
    preferredOwner: "bot",
    preferredMethods: ["openBank"],
  },
  depositing: {
    aliases: ["deposit", "bank my inventory"],
    preferredOwner: "bot",
    preferredMethods: ["depositItem"],
    preferredMethodBoost: 70,
  },
  withdrawing: {
    aliases: ["withdraw", "take from bank"],
    preferredOwner: "bot",
    preferredMethods: ["withdrawItem"],
    preferredMethodBoost: 70,
  },
  combat: {
    aliases: ["attack", "fight", "combat", "npc"],
    preferredOwner: "bot",
  },
  inventory: {
    aliases: ["item", "use item", "use on", "drop", "equip"],
    preferredOwner: "bot",
  },
  interaction: {
    aliases: ["interact", "object", "location", "loc", "spot"],
    preferredOwner: "bot",
  },
  stateInspection: {
    aliases: ["state", "position", "current", "skills", "inventory"],
    preferredOwner: "sdk",
    preferredMethods: ["getState"],
  },
  discovery: {
    aliases: ["find", "nearby", "scan", "locate", "search"],
    preferredOwner: "sdk",
  },
  pathInspection: {
    aliases: ["path", "route", "reachable", "can i get", "can i reach", "check path"],
    preferredOwner: "sdk",
    preferredMethods: ["findPath", "sendFindPath"],
  },
} as const;

type Intent = (typeof INTENTS)[keyof typeof INTENTS];

function defaultRepoRoot(): string {
  const moduleDirectory = dirname(fileURLToPath(import.meta.url));
  return resolve(moduleDirectory, "../../rs-sdk");
}

function rawWords(value: string): string[] {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? [];
}

function words(value: string): string[] {
  return rawWords(value).filter((word) => !STOP_WORDS.has(word));
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

function tokensMatch(left: string, right: string): boolean {
  return left === right || (
    left.length >= 4
    && right.length >= 4
    && (left.startsWith(right) || right.startsWith(left))
  );
}

function activeIntents(query: string): Intent[] {
  const queryWords = rawWords(query);
  const queryTokens = queryWords.filter((word) => !STOP_WORDS.has(word)).map(stem);

  return Object.values(INTENTS).filter((intent) =>
    intent.aliases.some((alias) => {
      const aliasWords = rawWords(alias);
      const candidates = aliasWords.length > 1 ? queryWords.map(stem) : queryTokens;
      return aliasWords
        .map(stem)
        .every((aliasToken) => candidates.some((queryToken) => tokensMatch(queryToken, aliasToken)));
    }),
  );
}

function matchesIntent(fieldTokens: string[], intent: Intent): boolean {
  const intentTokens = intent.aliases.flatMap((alias) => rawWords(alias).map(stem));
  return fieldTokens.some((fieldToken) =>
    intentTokens.some((intentToken) => tokensMatch(fieldToken, intentToken)),
  );
}

function parseApiDocument(contents: string, source: string): Omit<SdkSearchResult, "score">[] {
  const entries: Omit<SdkSearchResult, "score">[] = [];
  let owner: SdkApiOwner | undefined;
  let section = "";

  for (const [index, line] of contents.split(/\r?\n/).entries()) {
    if (line.startsWith("## BotActions")) owner = "bot";
    else if (line.startsWith("## BotSDK")) owner = "sdk";
    else if (line.startsWith("## ")) owner = undefined;
    else if (line.startsWith("### ")) section = line.slice(4).trim();

    if (!owner) continue;

    const row = line.match(/^\|\s*`(.+)`\s*\|\s*(.*?)\s*\|\s*$/);
    if (!row) continue;

    const signature = row[1].replaceAll("\\|", "|");
    const method = signature.match(/^(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(/)?.[1];
    if (!method) continue;

    entries.push({
      owner,
      method,
      signature,
      description: row[2].replaceAll("\\|", "|"),
      section,
      source,
      line: index + 1,
    });
  }

  return entries;
}

function rank(
  entry: Omit<SdkSearchResult, "score">,
  query: string,
  queryTokens: string[],
  queryIntents: Intent[],
): number {
  const normalizedQuery = query.trim().toLowerCase();
  const qualifiedName = `${entry.owner}.${entry.method}`.toLowerCase();
  const method = entry.method.toLowerCase();
  const methodTokens = words(entry.method).map(stem);
  const sectionTokens = words(entry.section).map(stem);
  const descriptionTokens = words(entry.description).map(stem);
  const detailTokens = new Set([...sectionTokens, ...descriptionTokens]);
  let score = 0;

  if (normalizedQuery === qualifiedName) score += 160;
  if (normalizedQuery === method) score += 140;
  if (normalizedQuery.includes(qualifiedName)) score += 100;
  if (normalizedQuery.includes(method)) score += 80;

  for (const token of queryTokens.map(stem)) {
    if (methodTokens.includes(token)) score += 32;
    if (detailTokens.has(token)) score += 7;
    else if ([...detailTokens].some((candidate) => candidate.startsWith(token) || token.startsWith(candidate))) score += 3;
  }

  if (/\bhigh[ -]?level\b/i.test(query) && entry.owner === "bot") score += 75;
  if (/\blow[ -]?level\b/i.test(query) && entry.owner === "sdk") score += 75;
  if (/\bbot\b/i.test(query) && entry.owner === "bot") score += 45;
  if (/\bsdk\b/i.test(query) && entry.owner === "sdk") score += 45;

  for (const intent of queryIntents) {
    if (matchesIntent(methodTokens, intent)) score += 30;
    if (matchesIntent(sectionTokens, intent)) score += 32;
    if (matchesIntent(descriptionTokens, intent)) score += 8;
    if (entry.owner === intent.preferredOwner) score += 20;
    if ("preferredMethods" in intent && intent.preferredMethods.some((name) => name === entry.method)) {
      score += "preferredMethodBoost" in intent ? intent.preferredMethodBoost : 20;
    }
  }

  return score;
}

export async function searchSdk(
  query: string,
  options: SearchSdkOptions = {},
): Promise<SdkSearchResult[]> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) throw new Error("query must not be empty");

  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  const apiPath = resolve(repoRoot, "sdk/API.md");
  const apiFile = Bun.file(apiPath);
  if (!(await apiFile.exists())) {
    throw new Error(`rs-sdk API documentation was not found at ${apiPath}`);
  }

  const entries = parseApiDocument(await apiFile.text(), "sdk/API.md");
  const queryTokens = words(trimmedQuery);
  const queryIntents = activeIntents(trimmedQuery);

  return entries
    .map((entry) => ({ ...entry, score: rank(entry, trimmedQuery, queryTokens, queryIntents) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.method.localeCompare(right.method))
    .slice(0, options.limit ?? DEFAULT_LIMIT);
}

export function formatSdkSearchResults(query: string, results: SdkSearchResult[]): string {
  if (results.length === 0) {
    return `No documented bot.* or sdk.* APIs matched "${query}".`;
  }

  return results
    .map((result) => {
      const signature = result.signature
        .replace(/^async\s+/, "")
        .replace(result.method, `${result.owner}.${result.method}`);
      const level = result.owner === "bot" ? "High-level helper" : "Low-level SDK API";
      const firstSentence = result.description.split(/\.\s/)[0];
      const description = firstSentence.length > 280
        ? `${firstSentence.slice(0, 277).trimEnd()}...`
        : firstSentence.endsWith(".") ? firstSentence : `${firstSentence}.`;
      return `${signature}\n${level}: ${description}\nSource: ${result.source}:${result.line}`;
    })
    .join("\n\n");
}
