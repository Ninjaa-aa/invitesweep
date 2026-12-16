import { keywordMatcher, normalize } from './text';
import type { Invitation } from './types';

export interface FilterSpec {
  /** Substring of the person's name (accent and case insensitive). */
  nameQuery: string;
  /** Keep rows whose headline matches any of these (empty = keep all). */
  include: string[];
  /** Drop rows whose headline matches any of these. */
  exclude: string[];
  /** Only invitations at least this many days old (null = any age). */
  minAgeDays: number | null;
  /** Filter on whether the invitation came with a note. */
  note: 'any' | 'yes' | 'no';
}

export const EMPTY_FILTER: FilterSpec = {
  nameQuery: '',
  include: [],
  exclude: [],
  minAgeDays: null,
  note: 'any',
};

/** Starting chips in the UI; users can add and remove their own. */
export const DEFAULT_KEYWORDS = [
  'HR',
  'Recruiter',
  'Talent',
  'Hiring',
  'CEO',
  'Founder',
  'Co-Founder',
  'CTO',
];

const DAY_MS = 24 * 60 * 60 * 1000;

export interface FilterResult<T extends Invitation> {
  /** Rows that pass the filters and are not protected. */
  matched: T[];
  /** Rows that would have matched but are on the protect list. */
  protectedMatches: T[];
}

function compile(words: string[]): RegExp[] {
  return words.map(keywordMatcher).filter((re): re is RegExp => re !== null);
}

/**
 * Applies the user's filters. Pure and synchronous so it can be unit tested
 * and re-run on every keystroke.
 */
export function applyFilters<T extends Invitation>(
  rows: readonly T[],
  spec: FilterSpec,
  protectedUrns: ReadonlySet<string>,
  now: number,
): FilterResult<T> {
  const nameQuery = normalize(spec.nameQuery.trim());
  const include = compile(spec.include);
  const exclude = compile(spec.exclude);
  const minAgeMs = spec.minAgeDays === null ? null : spec.minAgeDays * DAY_MS;

  const matched: T[] = [];
  const protectedMatches: T[] = [];

  for (const row of rows) {
    const isPerson = row.kind === 'connection';
    const name = isPerson ? row.name : row.title;
    const headline = isPerson ? row.headline : row.subtitle;

    if (nameQuery && !normalize(name).includes(nameQuery)) continue;
    // Matchers are built from normalized keywords, so test the normalized headline.
    const text = normalize(headline);
    if (include.length && !include.some((re) => re.test(text))) continue;
    if (exclude.some((re) => re.test(text))) continue;
    if (minAgeMs !== null && (row.sentAt === null || now - row.sentAt < minAgeMs)) continue;
    if (spec.note !== 'any') {
      const hasNote = isPerson && row.hasNote;
      if ((spec.note === 'yes') !== hasNote) continue;
    }

    if (isPerson && protectedUrns.has(row.memberUrn)) protectedMatches.push(row);
    else matched.push(row);
  }

  return { matched, protectedMatches };
}
