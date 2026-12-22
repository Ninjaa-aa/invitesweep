import { EMPTY_FILTER, type FilterSpec } from '../../src/core/filters';
import {
  MAX_SAVED_FILTERS,
  applySaved,
  hasSavableFilter,
  matchingSaved,
  removeSaved,
  sanitizeSaved,
  upsertSaved,
  type SavedFilter,
} from '../../src/core/saved-filters';

const spec = (over: Partial<FilterSpec>): FilterSpec => ({ ...EMPTY_FILTER, ...over });
const recruiters: SavedFilter = {
  name: 'Recruiters',
  include: ['Recruiter', 'HR'],
  exclude: [],
  minAgeDays: null,
  note: 'any',
};

describe('hasSavableFilter', () => {
  it('is false for the empty filter and for a name search alone', () => {
    expect(hasSavableFilter(EMPTY_FILTER)).toBe(false);
    expect(hasSavableFilter(spec({ nameQuery: 'ana' }))).toBe(false);
  });

  it('is true once a keyword, age or note filter is set', () => {
    expect(hasSavableFilter(spec({ include: ['HR'] }))).toBe(true);
    expect(hasSavableFilter(spec({ exclude: ['CEO'] }))).toBe(true);
    expect(hasSavableFilter(spec({ minAgeDays: 30 }))).toBe(true);
    expect(hasSavableFilter(spec({ note: 'yes' }))).toBe(true);
  });
});

describe('upsertSaved', () => {
  it('adds a filter under a trimmed name and leaves the name search out', () => {
    const list = upsertSaved(
      [],
      '  Recruiters ',
      spec({ nameQuery: 'bo', include: ['Recruiter', 'HR'] }),
    );
    expect(list).toEqual([recruiters]);
  });

  it('replaces a filter with the same name, ignoring case', () => {
    const list = upsertSaved([recruiters], 'recruiters', spec({ include: ['Talent'] }));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'recruiters', include: ['Talent'] });
  });

  it('refuses an empty name and stops at the limit', () => {
    expect(upsertSaved([recruiters], '   ', spec({ include: ['CTO'] }))).toEqual([recruiters]);
    const full = Array.from({ length: MAX_SAVED_FILTERS }, (_, i) => ({
      ...recruiters,
      name: `f${i}`,
    }));
    expect(upsertSaved(full, 'one more', spec({ include: ['CTO'] }))).toBe(full);
    // Replacing an existing one still works when the list is full.
    expect(upsertSaved(full, 'f0', spec({ include: ['CTO'] }))[0]!.include).toEqual(['CTO']);
  });
});

describe('removeSaved', () => {
  it('removes by name, ignoring case', () => {
    expect(removeSaved([recruiters], 'RECRUITERS')).toEqual([]);
    expect(removeSaved([recruiters], 'other')).toEqual([recruiters]);
  });
});

describe('applySaved', () => {
  it('replaces the filters and keeps the current name search', () => {
    const current = spec({ nameQuery: 'ana', include: ['CEO'], minAgeDays: 7, note: 'no' });
    expect(applySaved(current, recruiters)).toEqual(
      spec({ nameQuery: 'ana', include: ['Recruiter', 'HR'] }),
    );
  });
});

describe('matchingSaved', () => {
  it('finds the saved filter equal to the current one, whatever the keyword order', () => {
    expect(
      matchingSaved([recruiters], spec({ include: ['HR', 'Recruiter'], nameQuery: 'x' })),
    ).toBe(recruiters);
    expect(matchingSaved([recruiters], spec({ include: ['HR'] }))).toBeUndefined();
    expect(
      matchingSaved([recruiters], spec({ include: ['HR', 'Recruiter'], note: 'yes' })),
    ).toBeUndefined();
  });
});

describe('sanitizeSaved', () => {
  it('keeps well-formed entries and drops broken ones from storage', () => {
    const stored: unknown = [
      recruiters,
      { name: '', include: [], exclude: [], minAgeDays: null, note: 'any' },
      { name: 'Bad note', include: [], exclude: [], minAgeDays: null, note: 'maybe' },
      { name: 'Old', include: ['HR', 3], exclude: 'x', minAgeDays: -5, note: 'yes' },
      'junk',
    ];
    expect(sanitizeSaved(stored)).toEqual([
      recruiters,
      { name: 'Old', include: ['HR'], exclude: [], minAgeDays: null, note: 'yes' },
    ]);
    expect(sanitizeSaved(undefined)).toEqual([]);
  });
});
