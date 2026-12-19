import { EMPTY_FILTER, type FilterSpec } from './filters';

/**
 * A named set of filters the user can reuse on both tabs. The name search is
 * left out on purpose: a saved filter describes a kind of person (for example
 * recruiters), not one person.
 */
export interface SavedFilter {
  name: string;
  include: string[];
  exclude: string[];
  minAgeDays: number | null;
  note: FilterSpec['note'];
}

export const MAX_SAVED_FILTERS = 20;
export const MAX_SAVED_NAME = 40;

const NOTES: readonly FilterSpec['note'][] = ['any', 'yes', 'no'];

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** True when the filter holds something worth saving beyond a name search. */
export function hasSavableFilter(spec: FilterSpec): boolean {
  return (
    spec.include.length > 0 ||
    spec.exclude.length > 0 ||
    spec.minAgeDays !== null ||
    spec.note !== EMPTY_FILTER.note
  );
}

/**
 * Saves `spec` under `name`, replacing a filter with the same name (case
 * ignored). Returns the list unchanged for an empty name, or when the list is
 * full and the name is new.
 */
export function upsertSaved(list: SavedFilter[], name: string, spec: FilterSpec): SavedFilter[] {
  const clean = name.trim().slice(0, MAX_SAVED_NAME);
  if (!clean) return list;
  const entry: SavedFilter = {
    name: clean,
    include: [...spec.include],
    exclude: [...spec.exclude],
    minAgeDays: spec.minAgeDays,
    note: spec.note,
  };
  const index = list.findIndex((f) => sameName(f.name, clean));
  if (index >= 0) return list.map((f, i) => (i === index ? entry : f));
  if (list.length >= MAX_SAVED_FILTERS) return list;
  return [...list, entry];
}

export function removeSaved(list: SavedFilter[], name: string): SavedFilter[] {
  return list.filter((f) => !sameName(f.name, name));
}

/** Replaces the current filters with a saved one, keeping the name search. */
export function applySaved(current: FilterSpec, saved: SavedFilter): FilterSpec {
  return {
    nameQuery: current.nameQuery,
    include: [...saved.include],
    exclude: [...saved.exclude],
    minAgeDays: saved.minAgeDays,
    note: saved.note,
  };
}

const sameWords = (a: string[], b: string[]) => {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((w) => set.has(w));
};

/** The saved filter equal to the current filters, if any (keyword order ignored). */
export function matchingSaved(list: SavedFilter[], spec: FilterSpec): SavedFilter | undefined {
  return list.find(
    (f) =>
      sameWords(f.include, spec.include) &&
      sameWords(f.exclude, spec.exclude) &&
      f.minAgeDays === spec.minAgeDays &&
      f.note === spec.note,
  );
}

const words = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((w): w is string => typeof w === 'string' && w !== '') : [];

/** Reads saved filters from storage, dropping anything malformed. */
export function sanitizeSaved(value: unknown): SavedFilter[] {
  if (!Array.isArray(value)) return [];
  const out: SavedFilter[] = [];
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue;
    const f = raw as Record<string, unknown>;
    if (typeof f.name !== 'string' || !f.name.trim()) continue;
    if (!NOTES.includes(f.note as FilterSpec['note'])) continue;
    const age = f.minAgeDays;
    out.push({
      name: f.name.trim().slice(0, MAX_SAVED_NAME),
      include: words(f.include),
      exclude: words(f.exclude),
      minAgeDays:
        typeof age === 'number' && Number.isFinite(age) && age >= 1 ? Math.round(age) : null,
      note: f.note as FilterSpec['note'],
    });
  }
  return out.slice(0, MAX_SAVED_FILTERS);
}
