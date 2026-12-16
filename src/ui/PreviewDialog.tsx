import { useEffect, useRef, useState } from 'react';
import { PACING } from '../core/settings';
import type { ActionKind, Invitation } from '../core/types';
import { ACTION_LABEL, duration, estimate } from './format';

export function PreviewDialog(props: {
  action: ActionKind;
  rows: Invitation[];
  remainingToday: number;
  busy: boolean;
  error: string | null;
  onConfirm(dryRun: boolean): void;
  onCancel(): void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [dryRun, setDryRun] = useState(false);
  const [checked, setChecked] = useState(false);
  const big = props.rows.length > PACING.confirmAbove;
  const label = ACTION_LABEL[props.action];
  const todayCount = Math.min(props.rows.length, props.remainingToday);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog ref={ref} className="preview" onCancel={props.onCancel} aria-labelledby="preview-title">
      <div className="preview-body">
        <h2 id="preview-title">
          {label.verb} {props.rows.length} {props.rows.length === 1 ? 'person' : 'people'}?
        </h2>
        {props.action === 'withdraw' && (
          <p className="notice warn">
            LinkedIn will not let you invite these people again for up to 3 weeks.
          </p>
        )}
        {props.action === 'ignore' && (
          <p className="notice warn">Ignored invitations cannot be brought back.</p>
        )}
        <p className="muted">
          {dryRun
            ? 'Dry run: nothing is sent to LinkedIn. Each step is only written to History.'
            : todayCount < props.rows.length
              ? `${todayCount} can be done today within your daily limit. Press Resume tomorrow for the rest.`
              : `This takes about ${duration(estimate(props.rows.length))}. Keep the LinkedIn tab open.`}
        </p>
        <ol>
          {props.rows.map((r) => (
            <li key={r.id}>{r.kind === 'connection' ? r.name : r.title}</li>
          ))}
        </ol>
      </div>
      <div className="preview-foot">
        <label className="toggle">
          <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
          Dry run
        </label>
        {big && !dryRun && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            I checked this list
          </label>
        )}
        <button type="button" className="secondary" onClick={props.onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={props.action === 'accept' ? 'primary' : 'danger'}
          disabled={
            props.busy || (big && !dryRun && !checked) || (!dryRun && props.remainingToday === 0)
          }
          onClick={() => props.onConfirm(dryRun)}
        >
          {dryRun ? 'Start dry run' : `${label.verb} ${props.rows.length}`}
        </button>
      </div>
      {props.error && <p className="error preview-body">{props.error}</p>}
      {!dryRun && props.remainingToday === 0 && (
        <p className="error preview-body">Today's limit is used up. Try again tomorrow.</p>
      )}
    </dialog>
  );
}
