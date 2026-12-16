/** Local calendar day as YYYY-MM-DD; daily caps reset at local midnight. */
export function localDay(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Uniform random integer in [min, max]. `random` is injectable for tests. */
export function randomBetween(
  [min, max]: readonly [number, number],
  random: () => number = Math.random,
): number {
  return Math.round(min + random() * (max - min));
}
