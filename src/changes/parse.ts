import { compareVersions } from '../semver.js';

export type ItemKind = 'breaking' | 'feature' | 'other';

export interface ChangeItem {
  text: string;
  kind: ItemKind;
}

export interface Section {
  version: string;
  items: ChangeItem[];
}

export interface SelectedChanges {
  releases: number;
  breaking: string[];
  features: string[];
}

// A version inside a heading: "## 7.0.0", "## [2.1.0] - 2025-01-02", "# ai@5.0.0", "v1.2.3 (date)".
const VERSION_IN_TEXT = /(?<![\w.])v?(\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.]+|(?:a|b|rc|\.dev|\.post)\d+)?)(?![\w.])/i;

const BREAKING_HEADING = /breaking|major changes?|incompatib|removed|removals?|migrat|upgrade guide/i;
const FEATURE_HEADING = /minor changes?|features?|added|\bnew\b(?! contributors)|enhancements?/i;
const SKIP_HEADING = /contributors|dependencies|thanks|credits/i;
const NOISE =
  /^(updated? dependenc|dependenc(y|ies) updates?|bump(ed)? |chore\(deps|build\(deps|release v?\d|merge (pull|branch)|(start|enter|exit|begin)\b.*\b(pre-?release|beta|alpha)\b)|made their first contribution|^[\w .-]*\b\d+(\.\d+)* (beta|alpha)$/i;
// Words that make a breaking change worth reading first.
const IMPORTANT = /\b(remov|renam|drop|replac|deprecat|no longer|now requires?|requires? node|instead|esm-only|must)\w*/i;

export function versionIn(text: string): string | null {
  return text.match(VERSION_IN_TEXT)?.[1] ?? null;
}

/**
 * Split a changelog into one section per version heading and pull out its bullet points.
 * Works for Markdown (#-headings) and reStructuredText / setext (underlined) headings,
 * Keep a Changelog, Changesets and GitHub's generated release notes.
 */
export function parseChangelog(text: string): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;
  let sub = '';
  let inCode = false;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    const heading = headingText(line, lines[i + 1]);
    if (heading !== null) {
      if (heading.underlined) i++; // skip the ==== / ---- line
      const v = versionIn(heading.text);
      if (v && !FEATURE_HEADING.test(heading.text) && !BREAKING_HEADING.test(heading.text)) {
        current = { version: v, items: [] };
        sections.push(current);
        sub = '';
      } else {
        sub = heading.text;
      }
      continue;
    }

    if (current) addItem(current.items, line, sub);
  }
  return sections;
}

/** Items from a block with no version headings of its own, such as a GitHub release body. */
export function parseItems(text: string): ChangeItem[] {
  const items: ChangeItem[] = [];
  let sub = '';
  let inCode = false;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const heading = headingText(line, lines[i + 1]);
    if (heading !== null) {
      if (heading.underlined) i++;
      sub = heading.text;
      continue;
    }
    addItem(items, line, sub);
  }
  return items;
}

function headingText(line: string, next: string | undefined): { text: string; underlined: boolean } | null {
  const md = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
  if (md) return { text: stripMarkdown(md[1]), underlined: false };
  // Setext / reStructuredText: a line of text followed by ===, --- or ~~~ at least as long.
  if (next && line.trim() && !/^\s*([-*+]|\d+\.)\s/.test(line) && /^\s*([=\-~^"])\1{2,}\s*$/.test(next)) {
    return { text: stripMarkdown(line.trim()), underlined: true };
  }
  // A bold line on its own, e.g. "**Breaking changes**".
  const bold = line.match(/^\s*\*\*([^*]+)\*\*:?\s*$/);
  if (bold) return { text: bold[1].trim(), underlined: false };
  return null;
}

// Items whose nested bullets should be folded in ("Removed APIs:" followed by a list).
const open = new WeakSet<ChangeItem>();

function addItem(items: ChangeItem[], line: string, sub: string): void {
  if (SKIP_HEADING.test(sub)) return;
  const nested = line.match(/^ {2,}[-*+]\s+(.*)$/);
  const last = items.at(-1);
  if (nested && last && open.has(last)) {
    const part = clean(nested[1]).replace(/[.;]$/, '');
    if (last.text.length < 200) last.text = `${last.text}${last.text.endsWith(':') ? ' ' : ', '}${part}`;
    return;
  }
  const bullet = line.match(/^( ?)[-*+]\s+(.*)$/) ?? line.match(/^( ?)\d+[.)]\s+(.*)$/);
  let raw: string | null = bullet ? bullet[2] : null;
  // Under a "Breaking changes" heading, plain paragraphs count too (common in .rst changelogs).
  if (!raw && BREAKING_HEADING.test(sub) && /^\S/.test(line) && line.trim().length > 20) raw = line;
  if (!raw) return;

  const text = clean(raw);
  if (text.length < 4 || NOISE.test(text)) return;
  const item = { text, kind: kindOf(raw, text, sub) };
  items.push(item);
  if (text.endsWith(':')) open.add(item);
}

function kindOf(raw: string, text: string, sub: string): ItemKind {
  if (BREAKING_HEADING.test(sub)) return 'breaking';
  if (/BREAKING|\bbreaking changes?\b|^\W*breaking\b|⚠️|💥/i.test(raw) && !/breaking (early|out|loop)/i.test(raw)) return 'breaking';
  if (/^\w+(\([^)]*\))?!:/.test(text)) return 'breaking'; // conventional commits "feat!:"
  if (FEATURE_HEADING.test(sub)) return 'feature';
  if (/^(feat|add)/i.test(text)) return 'feature';
  return 'other';
}

function stripMarkdown(s: string): string {
  return s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();
}

/** Turn one changelog bullet into a short, readable line. */
export function clean(raw: string): string {
  let s = raw;
  // Changesets (changelog-github): "[#123](url) [`abc1234`](url) Thanks [@x](url)! - text"
  s = s.replace(/^.*?Thanks \[?@[\w-]+\]?(?:\([^)]*\))?!\s*-\s*/, '');
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'); // links → their text
  s = s.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|\s)\*\(([^)]+)\)\*/g, '$1($2)'); // **bold**, *(scope)*
  s = s.replace(/^`?[0-9a-f]{7,40}`?:?\s+/i, ''); // leading commit hash
  s = s.replace(/^#\d+\s+/, '');
  s = s.replace(/\s+by @[\w-]+(\s+in https?:\/\/\S+)?$/, ''); // GitHub generated notes
  s = s.replace(/\s+in https?:\/\/github\.com\/\S+$/, '');
  s = s.replace(/\s*\(\s*(#\d+|`?[0-9a-f]{7,40}`?)(\s*,\s*(#\d+|`?[0-9a-f]{7,40}`?))*\s*\)/gi, '');
  s = s.replace(/\s+(#\d+|`[0-9a-f]{7,40}`)$/i, '');
  s = s.replace(/^\**\s*(⚠️\s*)?breaking(\s+changes?)?\s*\**\s*[:-]?\s*\**\s*/i, '');
  s = s.replace(/\s+/g, ' ').trim().replace(/^[,;:.\-–—\s]+/, '');
  return s.length > 200 ? `${s.slice(0, 197).trimEnd()}…` : s;
}

/** Releases after `known` up to and including `installed`, with duplicates removed. */
export function selectChanges(sections: Section[], known: string | null, installed: string): SelectedChanges {
  const inRange = sections.filter(
    (s) => (!known || compareVersions(s.version, known) > 0) && compareVersions(s.version, installed) <= 0,
  );
  const seen = new Set<string>();
  const breaking: string[] = [];
  const features: string[] = [];
  for (const s of inRange) {
    for (const item of s.items) {
      const key = item.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      if (item.kind === 'breaking') breaking.push(item.text);
      else if (item.kind === 'feature') features.push(item.text);
    }
  }
  // Removals and renames first; otherwise keep the changelog's order.
  const ranked = [...breaking.filter((b) => IMPORTANT.test(b)), ...breaking.filter((b) => !IMPORTANT.test(b))];
  return { releases: new Set(inRange.map((s) => s.version)).size, breaking: ranked.slice(0, 50), features: features.slice(0, 50) };
}
