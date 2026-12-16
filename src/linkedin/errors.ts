import type { Diagnostics } from '../core/diagnostics';

/** LinkedIn answered with a non-2xx status while listing. */
export class HttpError extends Error {
  constructor(
    readonly endpoint: string,
    readonly status: number,
  ) {
    super(`${endpoint} answered ${status}`);
    this.name = 'HttpError';
  }
}

/** LinkedIn's response no longer has the shape this version understands. */
export class LinkedInChangedError extends Error {
  constructor(readonly diagnostics: Omit<Diagnostics, 'extensionVersion' | 'userAgent'>) {
    super(`LinkedIn changed the ${diagnostics.endpoint} response`);
    this.name = 'LinkedInChangedError';
  }
}
