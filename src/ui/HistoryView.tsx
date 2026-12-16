import { useState } from 'react';
import type { HistoryEntry } from '../core/runner';
import * as store from '../storage/store';
import { ACTION_LABEL, timeAgo } from './format';

const RESULT_LABEL: Record<HistoryEntry['result'], string> = {
  done: 'done',
  'dry-run': 'dry run',
  gone: 'already gone',
  rejected: 'refused',
  'rate-limited': 'rate limited',
  'signed-out': 'signed out',
  forbidden: 'refused',
  transient: 'failed',
};

export function HistoryView(props: { history: HistoryEntry[]; now: number }) {
  const [confirming, setConfirming] = useState(false);
  const recent = props.history.slice(-300).reverse();

  return (
    <div className="view">
      <div className="summary">
        <span>
          {props.history.length} actions kept on this device (newest first, up to{' '}
          {store.HISTORY_LIMIT}).
        </span>
        {confirming ? (
          <span>
            <button
              type="button"
              className="link"
              onClick={() => void store.clearHistory().then(() => setConfirming(false))}
            >
              Yes, clear
            </button>
            <button type="button" className="link" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="link"
            disabled={!props.history.length}
            onClick={() => setConfirming(true)}
          >
            Clear history
          </button>
        )}
      </div>
      {recent.length === 0 ? (
        <p className="empty">Nothing yet.</p>
      ) : (
        <ul className="history card">
          {recent.map((h, i) => (
            <li key={`${h.jobId}-${h.id}-${i}`}>
              <span>
                {ACTION_LABEL[h.action].verb} <strong>{h.name}</strong>
              </span>
              <span className="meta">
                {RESULT_LABEL[h.result]} · {timeAgo(h.at, props.now)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
