import { applyFilters, EMPTY_FILTER, type FilterSpec } from '../../src/core/filters';
import { page, received, sent } from './factories';

const NOW = Date.UTC(2026, 11, 17);
const DAY = 86_400_000;
const run = <T extends Parameters<typeof applyFilters>[0][number]>(
  rows: T[],
  spec: Partial<FilterSpec>,
  protectedUrns: string[] = [],
) => applyFilters(rows, { ...EMPTY_FILTER, ...spec }, new Set(protectedUrns), NOW);

describe('applyFilters', () => {
  const ana = received({ name: 'Ána Smith', headline: 'HR Manager' });
  const bob = received({ name: 'Bob Jones', headline: 'Co-Founder & CEO @ Startup' });
  const cy = received({ name: 'Cy Chrome', headline: 'Chrome extension developer', hasNote: true });

  it('returns everything for an empty filter', () => {
    expect(run([ana, bob, cy], {}).matched).toEqual([ana, bob, cy]);
  });

  it('searches names without caring about case or accents', () => {
    expect(run([ana, bob, cy], { nameQuery: 'ana' }).matched).toEqual([ana]);
    expect(run([ana, bob, cy], { nameQuery: '  JONES ' }).matched).toEqual([bob]);
  });

  it('matches accented and unusual-dash keywords against headlines spelled the same way', () => {
    const fr = received({ id: 'fr', headline: 'Ingénieur logiciel' });
    const head = received({ id: 'hd', headline: 'Head\u2011of Talent' }); // non-breaking hyphen
    expect(run([fr, head], { include: ['Ingénieur'] }).matched).toEqual([fr]);
    expect(run([fr, head], { exclude: ['Ingénieur'] }).matched).toEqual([head]);
    expect(run([fr, head], { include: ['Head-of'] }).matched).toEqual([head]);
  });

  it('keeps rows matching any include keyword', () => {
    expect(run([ana, bob, cy], { include: ['HR', 'CEO'] }).matched).toEqual([ana, bob]);
  });

  it('drops rows matching any exclude keyword, and combines with include', () => {
    expect(run([ana, bob, cy], { exclude: ['HR'] }).matched).toEqual([bob, cy]);
    expect(run([ana, bob, cy], { include: ['HR', 'CEO'], exclude: ['Founder'] }).matched).toEqual([
      ana,
    ]);
  });

  it('filters by minimum age and treats unknown dates as not old enough', () => {
    const old = sent({ sentAt: NOW - 40 * DAY });
    const fresh = sent({ sentAt: NOW - 2 * DAY });
    const unknown = sent({ sentAt: null });
    expect(run([old, fresh, unknown], { minAgeDays: 30 }).matched).toEqual([old]);
    expect(run([old, fresh, unknown], { minAgeDays: null }).matched).toHaveLength(3);
  });

  it('filters by note', () => {
    expect(run([ana, cy], { note: 'yes' }).matched).toEqual([cy]);
    expect(run([ana, cy], { note: 'no' }).matched).toEqual([ana]);
  });

  it('moves protected people out of the match list, keyed by member URN', () => {
    const twin = received({ name: 'Ána Smith', headline: 'HR Manager' });
    const result = run([ana, twin], { include: ['HR'] }, [ana.memberUrn]);
    expect(result.matched).toEqual([twin]);
    expect(result.protectedMatches).toEqual([ana]);
  });

  it('filters page invitations on title and subtitle but never protects them', () => {
    const p = page({ title: 'Invite to follow Example Co', subtitle: 'HR software' });
    expect(run([p], { include: ['HR'] }).matched).toEqual([p]);
    expect(run([p], { nameQuery: 'example' }).matched).toEqual([p]);
  });
});
