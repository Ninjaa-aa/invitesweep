/**
 * What a single LinkedIn response means for the job. The runner decides what
 * to do with each outcome; keeping this table pure makes it easy to test.
 */
export type Outcome =
  /** The action succeeded. */
  | { type: 'done' }
  /** The invitation no longer exists (already handled elsewhere, or expired). */
  | { type: 'gone' }
  /** Not signed in. */
  | { type: 'signed-out' }
  /** 403: usually an expired CSRF token; worth one retry with a fresh token. */
  | { type: 'forbidden' }
  /** 429 or 999: LinkedIn wants us to stop. Never retried. */
  | { type: 'rate-limited'; status: number }
  /** 5xx or network failure: may retry the same item after a back-off. */
  | { type: 'transient'; status: number }
  /** Any other refusal: skip this item for good. */
  | { type: 'rejected'; status: number };

/** `status` 0 means the request never got an HTTP answer. */
export function classify(status: number): Outcome {
  if (status >= 200 && status < 300) return { type: 'done' };
  if (status === 404 || status === 410) return { type: 'gone' };
  if (status === 401) return { type: 'signed-out' };
  if (status === 403) return { type: 'forbidden' };
  if (status === 429 || status === 999) return { type: 'rate-limited', status };
  if (status === 0 || status >= 500) return { type: 'transient', status };
  return { type: 'rejected', status };
}
