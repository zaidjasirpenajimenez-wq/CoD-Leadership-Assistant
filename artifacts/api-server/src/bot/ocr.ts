import { createWorker, PSM, Worker } from "tesseract.js";
import { logger } from "../lib/logger";

let workerInstance: Worker | null = null;

// Mutex: queue OCR requests to prevent concurrent worker access (Tesseract is single-threaded)
let ocrQueue: Promise<unknown> = Promise.resolve();

const OCR_PAGE_SEGMENTATION_MODES = [PSM.SINGLE_BLOCK, PSM.SPARSE_TEXT] as const;

export async function getOcrWorker(): Promise<Worker> {
  if (!workerInstance) {
    workerInstance = await createWorker("eng", 1, {
      logger: () => {},
    });
  }
  return workerInstance;
}

export async function processImageOcr(imageUrl: string): Promise<string> {
  const result = ocrQueue.then(async () => {
    const worker = await getOcrWorker();
    const recognizedTexts: string[] = [];

    try {
      // Profile screenshots mix a large header with sparse UI labels. Run a
      // regular-block and sparse-text pass using the same worker to improve
      // recall without multiplying Tesseract's memory footprint.
      for (const pageSegmentationMode of OCR_PAGE_SEGMENTATION_MODES) {
        await worker.setParameters({
          tessedit_pageseg_mode: pageSegmentationMode,
          preserve_interword_spaces: "1",
        });
        const { data } = await worker.recognize(imageUrl);
        if (data.text.trim()) recognizedTexts.push(data.text);
      }

      if (recognizedTexts.length === 0) {
        throw new Error("OCR returned no text");
      }

      return mergeOcrTexts(recognizedTexts);
    } catch (err) {
      logger.error({ err }, "OCR processing failed");
      throw err;
    } finally {
      // Reset parameters after each image so queued requests remain isolated.
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: "0",
      }).catch((resetErr) => {
        logger.warn({ err: resetErr }, "Failed to reset OCR worker parameters");
      });
    }
  });

  // A failed request must not permanently block the next queued request.
  ocrQueue = result.catch(() => {});
  return result as Promise<string>;
}

function mergeOcrTexts(texts: string[]): string {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const text of texts) {
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const key = line.toLocaleLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(line);
    }
  }

  return merged.join("\n");
}

export async function terminateOcrWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.terminate();
    workerInstance = null;
  }
}

export interface ResourceScan {
  wood: number | null;
  gold: number | null;
  ore: number | null;
  mana: number | null;
  hasMana: boolean;
}

export function parseResourcesFromText(text: string): ResourceScan {
  const lines = text.toLocaleLowerCase().split(/\r?\n/);
  const result: ResourceScan = { wood: null, gold: null, ore: null, mana: null, hasMana: false };

  function extractNum(keywords: string[]): number | null {
    for (const line of lines) {
      if (keywords.some((keyword) => line.includes(keyword))) {
        const nums = line.match(/[\d][\d\s,.]*/g);
        if (nums && nums.length > 0) {
          const value = parseInt(nums[nums.length - 1].replace(/[^\d]/g, ""), 10);
          if (!isNaN(value)) return value;
        }
      }
    }
    return null;
  }

  result.wood = extractNum(["wood", "madera", "lumber"]);
  result.gold = extractNum(["gold", "oro", "coins"]);
  result.ore = extractNum(["ore", "mineral", "stone", "iron"]);
  result.mana = extractNum(["mana"]);
  result.hasMana = result.mana !== null && result.mana > 0;

  return result;
}

export interface ProfileScan {
  characterId: string | null;
  ign: string | null;
  gameServer: string | null;
  alliance: string | null;
}

/** Decode HTML entities that the Discord attachment URL pipeline may inject. */
function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// Keep OCR's common letter/number substitutions restricted to numeric values.
const NUMERIC_OCR_CHARS = "0-9OoQqDdIiLl|SsBbGgZz";
const PROFILE_LABELS = /^(?:name|ign|player|lord|nombre)\b|^character(?!\s*id)\b/i;
const SERVER_LABEL = /^(?:server|servidor|kingdom|reino)\b/i;
const CHARACTER_ID_LABEL = /(?:character\s*id|id\s*(?:personaje|jugador)|player\s*id|uid)\b/i;
const STAT_KEYWORDS =
  /poder|power|m[eé]rit|kill|trophy|trofeo|battle|batalla|gold|oro|wood|madera|fuerza|strength|troop|tropa|soldier|soldado|constru|investig|research|heal|cura|recruit|reclu|gather|recolect|donac|donation|puntos|points|ranking|rango|logro|achievement|muerte|dead|recurso|resource|cristal|crystal|gema|gem|food|comida|chest|cofre|fortuna|fortune|hierro|iron|stone|piedra|lumber|militar|combate|combat|alianza|alliance/i;

function normalizeDigits(value: string): string {
  return value
    .replace(/[OoQqDd]/g, "0")
    .replace(/[IiLl|]/g, "1")
    .replace(/[Ss]/g, "5")
    .replace(/[Bb]/g, "8")
    .replace(/[Gg]/g, "6")
    .replace(/[Zz]/g, "2")
    .replace(/\D/g, "");
}

function numericCandidates(value: string, minimumLength: number): string[] {
  // OCR may turn "5057-9040" into "5057 9040", or insert a letter between
  // digits. Keep the visual token together before normalizing it.
  const candidatePattern = new RegExp(
    `[${NUMERIC_OCR_CHARS}](?:[\\s.,\\-]*[${NUMERIC_OCR_CHARS}]){${Math.max(minimumLength - 1, 1)},}`,
    "gi",
  );
  return [...value.matchAll(candidatePattern)]
    .map((match) => normalizeDigits(match[0]))
    .filter((digits) => digits.length >= minimumLength);
}

function firstNumberAfterLabel(
  lines: string[],
  index: number,
  minimumLength: number,
  labelPattern: RegExp,
): string | null {
  const line = lines[index];
  const labelMatch = line.match(labelPattern);
  const valuePart = labelMatch
    ? line.slice((labelMatch.index ?? 0) + labelMatch[0].length)
    : line;
  const sameLine = numericCandidates(valuePart, minimumLength)[0];
  if (sameLine) return sameLine;

  return numericCandidates(lines[index + 1] ?? "", minimumLength)[0] ?? null;
}

export function parseProfileFromText(text: string): ProfileScan {
  const lines = decodeHtml(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const result: ProfileScan = { characterId: null, ign: null, gameServer: null, alliance: null };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // "Lord" is a common Call of Dragons profile label. The IGN can be
    // inline or on one of the next sparse-text lines.
    if (/\blord\b/i.test(line)) {
      if (!result.characterId) {
        const idMatch = line.match(/\b[I1]D[:\s#]+([0-9OoQqDdIiLl|SsBbGgZz][0-9OoQqDdIiLl|SsBbGgZz\s.,-]{5,})\b/i);
        if (idMatch) result.characterId = normalizeDigits(idMatch[1]);
      }
      if (!result.ign) {
        const letterCount = (value: string) => (value.match(/\p{L}/gu) ?? []).length;
        const isValidIgn = (value: string) =>
          value.length >= 3 &&
          !/^\d+$/.test(value) &&
          !/^(servidor|divis|alianza|poder|m[eé]rito|distinciones|perfil)/i.test(value) &&
          letterCount(value) >= 2;

        const inline = line
          .replace(/\blord[\s:]*/i, "")
          .replace(/\b[I1]D[:\s#]+[0-9OoQqDdIiLl|SsBbGgZz\s.,-]+/gi, "")
          .trim();
        if (isValidIgn(inline)) {
          result.ign = inline;
        } else {
          for (let j = i + 1; j <= i + 3 && j < lines.length; j++) {
            const candidate = lines[j].trim();
            if (isValidIgn(candidate)) {
              result.ign = candidate;
              i = j;
              break;
            }
          }
        }
      }
      continue;
    }

    if (!result.gameServer && SERVER_LABEL.test(line)) {
      result.gameServer = firstNumberAfterLabel(lines, i, 3, SERVER_LABEL);
    }

    // The alliance may be separated from its tag by the "Facción" header.
    if (!result.alliance && /\balianza\b/i.test(line)) {
      for (let j = i + 1; j <= i + 4 && j < lines.length; j++) {
        const candidate = lines[j].trim();
        if (!candidate || /^facc/i.test(candidate)) continue;
        if (/^(poder|m[eé]rito|servidor|distinciones)/i.test(candidate)) break;
        const clean = candidate.match(/^(\[[^\]]*\]|\S+)/);
        result.alliance = clean ? clean[1] : candidate.split(/\s{2,}/)[0];
        i = j;
        break;
      }
      continue;
    }

    // Require a real # marker for the strong token path. Generic numbers are
    // often power, kills, or resources and must never become profile fields.
    const hashTokens = [...line.matchAll(new RegExp(
      `#([${NUMERIC_OCR_CHARS}](?:[\\s.,\\-]*[${NUMERIC_OCR_CHARS}]){2,})`,
      "gi",
    ))];
    for (const token of hashTokens) {
      const digits = normalizeDigits(token[1]);
      if (digits.length >= 3 && digits.length <= 5 && !result.gameServer) {
        result.gameServer = digits;
      } else if (digits.length >= 6 && !result.characterId) {
        result.characterId = digits;
      }
    }

    // Labelled values are safe even when OCR omitted the # marker.
    if (!result.characterId && CHARACTER_ID_LABEL.test(line)) {
      result.characterId = firstNumberAfterLabel(lines, i, 6, CHARACTER_ID_LABEL);
    }

    if (!result.ign && PROFILE_LABELS.test(line)) {
      const ign = line.replace(PROFILE_LABELS, "").replace(/^[:\-\s]+/, "").trim();
      if (ign.length > 1 && !/^\d+$/.test(ign)) {
        result.ign = ign;
      } else if (lines[i + 1] && !/^\d+$/.test(lines[i + 1])) {
        result.ign = lines[i + 1];
      }
    }
  }

  // Do not use unlabelled numeric fallbacks: a false positive profile ID or
  // server causes an incorrect rejection, which is worse than asking for a
  // clearer screenshot.
  if (!result.ign) {
    const candidate = lines.find(
      (line) =>
        line.length > 1 &&
        line.length <= 40 &&
        !/^\W*\d[\d\s.,-]*\W*$/.test(line) &&
        !SERVER_LABEL.test(line) &&
        !STAT_KEYWORDS.test(line),
    );
    if (candidate) result.ign = candidate;
  }

  return result;
}