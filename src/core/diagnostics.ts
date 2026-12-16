import type { z } from 'zod';

/**
 * A report users can paste into a public GitHub issue. It deliberately holds
 * no values from LinkedIn: no names, URNs, URLs or text, only shapes.
 */
export interface Diagnostics {
  extensionVersion: string;
  userAgent: string;
  endpoint: string;
  status: number | null;
  issues: { code: string; path: string }[];
}

/** Keeps only the issue code and the path, with array indices removed. */
export function sanitizeIssues(issues: readonly z.core.$ZodIssue[]): Diagnostics['issues'] {
  const seen = new Set<string>();
  const out: Diagnostics['issues'] = [];
  for (const issue of issues) {
    const path = issue.path
      .filter((p) => typeof p === 'string')
      .map(String)
      .join('.');
    const key = `${issue.code}@${path}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ code: issue.code, path });
    }
  }
  return out.slice(0, 20);
}

export function formatDiagnostics(d: Diagnostics): string {
  return JSON.stringify(d, null, 2);
}
