import { duration, estimate, stopMessage, timeAgo } from '../../src/ui/format';

const NOW = Date.UTC(2026, 11, 17);
const DAY = 86_400_000;

describe('format', () => {
  it('timeAgo', () => {
    expect(timeAgo(NOW - 30_000, NOW)).toBe('1 minute ago');
    expect(timeAgo(NOW - 3 * 3_600_000, NOW)).toBe('3 hours ago');
    expect(timeAgo(NOW - DAY, NOW)).toBe('1 day ago');
    expect(timeAgo(NOW - 90 * DAY, NOW)).toBe('3 months ago');
    expect(timeAgo(null, NOW)).toBe('date unknown');
  });

  it('duration', () => {
    expect(duration(4_000)).toBe('4 s');
    expect(duration(12 * 60_000)).toBe('12 min');
    expect(duration(125 * 60_000)).toBe('2 h 5 min');
  });

  it('estimate grows with breaks', () => {
    expect(estimate(10)).toBe(55_000);
    expect(estimate(100)).toBeGreaterThan(100 * 5_500);
  });

  it('has a message for every stop reason', () => {
    expect(stopMessage('rate-limited')).toMatch(/24 hours/);
    expect(stopMessage('daily-cap', { action: 'withdraw' })).toMatch(/withdrawals/);
    expect(stopMessage(null)).toBe('');
  });
});
