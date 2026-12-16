import { keywordMatcher, normalize } from '../../src/core/text';

const matches = (kw: string, text: string) => keywordMatcher(kw)!.test(text);

describe('normalize', () => {
  it('strips accents, unifies dashes and lowercases', () => {
    expect(normalize('Café – CO‑Founder')).toBe('cafe - co-founder');
  });
});

describe('keywordMatcher', () => {
  it('matches whole words only', () => {
    expect(matches('HR', 'HR Manager at Example')).toBe(true);
    expect(matches('HR', 'Chrome extension developer')).toBe(false);
    expect(matches('HR', 'Senior HR-Partner')).toBe(true);
    expect(matches('CEO', 'CEOs club member')).toBe(false);
  });

  it('is case-insensitive and treats separators flexibly', () => {
    for (const text of ['Co-Founder & CEO', 'cofounder', 'Co Founder at X', 'CO‑FOUNDER']) {
      expect(matches('Co-Founder', text)).toBe(true);
    }
  });

  it('expands synonym groups', () => {
    expect(matches('HR', 'Human Resources Business Partner')).toBe(true);
    expect(matches('Recruiter', 'Talent Acquisition Lead')).toBe(true);
    expect(matches('CEO', 'Chief Executive Officer')).toBe(true);
  });

  it('lets Founder find Co-Founder in every spelling', () => {
    expect(matches('Founder', 'Co-Founder @ Startup')).toBe(true);
    expect(matches('Founder', 'Cofounder @ Startup')).toBe(true);
    expect(matches('Founder', 'Founder of Example')).toBe(true);
    expect(matches('Founder', 'Foundry engineer')).toBe(false);
  });

  it('handles non-Latin scripts and diacritics without ASCII-only boundaries', () => {
    expect(matches('ingénieur', 'Ingenieur logiciel')).toBe(true);
    expect(matches('HR', 'مدير HR في شركة')).toBe(true);
  });

  it('escapes regex characters in custom keywords', () => {
    expect(matches('C++', 'C++ developer')).toBe(true);
    expect(matches('C++', 'C developer')).toBe(false);
    expect(matches('Node.js', 'Node.js engineer')).toBe(true);
    expect(matches('Node.js', 'Nodexjs engineer')).toBe(false);
  });

  it('returns null for empty keywords', () => {
    expect(keywordMatcher('   ')).toBeNull();
  });
});
