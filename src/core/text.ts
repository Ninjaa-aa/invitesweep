const DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;
const COMBINING_MARKS = /\p{M}+/gu;

/** Lowercase, strip accents and unify dashes so "Café – Co‑Founder" ≈ "cafe - co-founder". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MARKS, '').replace(DASHES, '-').toLowerCase();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "co-founder" also matches "cofounder" and "co founder". */
function flexibleSeparators(keyword: string): string {
  return keyword
    .split(/[-\s]+/)
    .filter(Boolean)
    .map(escapeRegExp)
    .join('[-\\s]?');
}

/**
 * Spellings that mean the same thing. Every keyword in a group matches all of
 * the others, so the chip "HR" also finds "Human Resources".
 */
const SYNONYMS: string[][] = [
  ['hr', 'human resources', 'hrbp'],
  ['recruiter', 'recruiting', 'recruitment', 'talent acquisition'],
  ['ceo', 'chief executive officer'],
  ['cto', 'chief technology officer'],
  ['founder', 'co-founder'],
  ['hiring', 'we are hiring', "we're hiring"],
];

function variantsOf(keyword: string): string[] {
  const k = normalize(keyword.trim());
  const group = SYNONYMS.find((g) => g.includes(k));
  return group ?? [k];
}

/**
 * Builds a whole-word, Unicode-aware matcher for a keyword. JavaScript's `\b`
 * only knows ASCII letters, so letters and digits are checked with \p{L}/\p{N}.
 * "HR" therefore does not match "Chrome", and "Founder" matches "Co-Founder".
 */
export function keywordMatcher(keyword: string): RegExp | null {
  const variants = variantsOf(keyword).filter(Boolean).map(flexibleSeparators);
  if (!variants.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${variants.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}
