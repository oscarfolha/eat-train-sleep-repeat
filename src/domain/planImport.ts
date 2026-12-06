/**
 * Import a meal plan pasted from a spreadsheet (or a CSV file's text).
 * One row per food: template, meal, time, food, amount. Tabs (copied cells),
 * semicolons or commas separate the columns; a header row is skipped. Pure:
 * the data layer matches food names and writes the plan.
 */
import { LIMITS, cleanText, parseDecimal } from './validation';
import { isValidHHMM, toHHMM } from './time';

export const IMPORT_MAX_ROWS = 500;
export const IMPORT_MAX_TEXT = 100_000;

export interface ImportItem {
  food: string;
  quantity: number;
  /** 1-based line in the pasted text, for messages. */
  line: number;
}

export interface ImportMeal {
  name: string;
  time: string;
  items: ImportItem[];
}

export interface ImportTemplate {
  name: string;
  meals: ImportMeal[];
}

export type ImportErrorCode = 'columns' | 'name' | 'time' | 'amount' | 'tooMany';

export interface ImportError {
  line: number;
  code: ImportErrorCode;
}

export interface ParsedPlan {
  templates: ImportTemplate[];
  errors: ImportError[];
  /** Rows read as foods. */
  rows: number;
}

/** Split one line on `delimiter`, honouring "quoted, fields" and "" escapes. */
export function splitRow(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === delimiter) {
      out.push(cell);
      cell = '';
    } else cell += ch;
  }
  out.push(cell);
  return out.map((c) => c.trim());
}

export function detectDelimiter(lines: readonly string[]): string {
  const sample = lines.slice(0, 10).join('\n');
  if (sample.includes('\t')) return '\t';
  const count = (ch: string) => sample.split(ch).length - 1;
  return count(';') >= count(',') && count(';') > 0 ? ';' : ',';
}

/** "8:00", "08.00", "8h00", "8h" or "0800" to "08:00"; null if unreadable. */
export function parseTime(raw: string): string | null {
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?h?$/i.exec(raw.trim());
  if (!m) return null;
  const hhmm = toHHMM(Number(m[1]), Number(m[2] ?? 0));
  return isValidHHMM(hhmm) ? hhmm : null;
}

/** "150", "150 g", "1,5", "2 pc" to a number in range; null otherwise. */
export function parseAmount(raw: string): number | null {
  const m = /^([\d.,]+)\s*[a-zA-Zµ]*\.?$/.exec(raw.trim());
  if (!m) return null;
  const n = parseDecimal(m[1]);
  return n !== null && n > 0 && n <= LIMITS.quantityMax ? n : null;
}

export function parsePlanText(text: string): ParsedPlan {
  const lines = text.slice(0, IMPORT_MAX_TEXT).split(/\r?\n/);
  const delimiter = detectDelimiter(lines.filter((l) => l.trim() !== ''));
  const templates: ImportTemplate[] = [];
  const errors: ImportError[] = [];
  let rows = 0;
  let first = true;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    if (lines[i].trim() === '') continue;
    const cells = splitRow(lines[i], delimiter);
    const isFirst = first;
    first = false;
    if (cells.length < 5) {
      if (!isFirst) errors.push({ line: lineNo, code: 'columns' });
      continue;
    }
    const [rawTemplate, rawMeal, rawTime, rawFood, rawAmount] = cells;
    const time = parseTime(rawTime);
    const quantity = parseAmount(rawAmount);
    // A first row that isn't data is the header.
    if (isFirst && time === null && quantity === null) continue;
    if (rows >= IMPORT_MAX_ROWS) {
      errors.push({ line: lineNo, code: 'tooMany' });
      break;
    }
    const templateName = cleanText(rawTemplate, LIMITS.templateNameMax);
    const mealName = cleanText(rawMeal, LIMITS.mealNameMax);
    const food = cleanText(rawFood, LIMITS.nameMax);
    if (!templateName || !mealName || food.length < 2) {
      errors.push({ line: lineNo, code: 'name' });
      continue;
    }
    if (time === null) {
      errors.push({ line: lineNo, code: 'time' });
      continue;
    }
    if (quantity === null) {
      errors.push({ line: lineNo, code: 'amount' });
      continue;
    }
    rows += 1;
    const key = templateName.toLowerCase();
    let template = templates.find((t) => t.name.toLowerCase() === key);
    if (!template) {
      template = { name: templateName, meals: [] };
      templates.push(template);
    }
    let meal = template.meals.find(
      (m) => m.name.toLowerCase() === mealName.toLowerCase() && m.time === time,
    );
    if (!meal) {
      meal = { name: mealName, time, items: [] };
      template.meals.push(meal);
    }
    meal.items.push({ food, quantity, line: lineNo });
  }
  for (const t of templates) t.meals.sort((a, b) => a.time.localeCompare(b.time));
  return { templates, errors, rows };
}

/** Example shown on the import screen and in the user guide. */
export const IMPORT_EXAMPLE = [
  'Template\tMeal\tTime\tFood\tAmount',
  'Training day\tBreakfast\t08:00\tOats\t60',
  'Training day\tBreakfast\t08:00\tMilk\t200',
  'Training day\tLunch\t13:00\tChicken breast\t180',
  'Rest day\tBreakfast\t09:00\tGreek yogurt\t170',
].join('\n');
