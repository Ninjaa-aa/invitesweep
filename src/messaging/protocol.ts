import type { Diagnostics } from '../core/diagnostics';
import type { ActionKind, Direction, Invitation } from '../core/types';

/** Messages the side panel sends to the content script in the job's tab. */
export type PanelRequest =
  | { type: 'ping' }
  | { type: 'list'; dir: Direction }
  | {
      type: 'start';
      action: ActionKind;
      dir: Direction;
      dryRun: boolean;
      /** Ids exactly as shown in the confirmed preview. */
      ids: string[];
    }
  | { type: 'resume' }
  | { type: 'pause' }
  | { type: 'stop' };

export interface PingReply {
  ok: true;
  version: string;
  tab: Direction | null;
  running: boolean;
}

export type ListReply =
  { ok: true; items: Invitation[] } | { ok: false; error: ListError; diagnostics?: Diagnostics };

export type ListError = 'signed-out' | 'rate-limited' | 'linkedin-changed' | 'http' | 'busy';

export type CommandReply = { ok: true } | { ok: false; error: string };

/** Messages content scripts send to the background worker. */
export type LeaseRequest =
  | { type: 'lease/acquire'; jobId: string }
  | { type: 'lease/release'; jobId: string }
  | { type: 'tab/whoami' };

export interface LeaseReply {
  granted: boolean;
}

export interface WhoAmIReply {
  tabId: number;
}
