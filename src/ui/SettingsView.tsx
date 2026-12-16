import { useState } from 'react';
import type { Diagnostics } from '../core/diagnostics';
import { DEFAULT_KEYWORDS } from '../core/filters';
import { clampCap, MAX_CAPS, type CapBucket, type Settings } from '../core/settings';
import type { WithdrawMethod } from '../linkedin/withdraw';
import * as store from '../storage/store';

const METHOD_LABEL: Record<WithdrawMethod, string> = {
  'api-action': 'LinkedIn API (withdraw action)',
  'api-close': 'LinkedIn API (close invitations)',
  click: 'Clicking the Withdraw button on the Sent page',
};

function CapInput(props: { bucket: CapBucket; label: string; settings: Settings }) {
  const [value, setValue] = useState(String(props.settings.dailyCaps[props.bucket]));
  const save = () => {
    const cap = clampCap(props.bucket, Number(value));
    setValue(String(cap));
    void store.updateSettings((current) => ({
      ...current,
      dailyCaps: { ...current.dailyCaps, [props.bucket]: cap },
    }));
  };
  return (
    <label>
      {props.label} (1 to {MAX_CAPS[props.bucket]})
      <input
        type="number"
        min={1}
        max={MAX_CAPS[props.bucket]}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
      />
    </label>
  );
}

export function SettingsView(props: {
  settings: Settings;
  withdrawMethod: { method: WithdrawMethod; verified: boolean } | null;
  cooldownUntil: number;
  diagnostics: Diagnostics | null;
  version: string;
  now: number;
}) {
  const { settings } = props;
  const save = (next: Partial<Settings>) =>
    store.updateSettings((current) => ({ ...current, ...next }));

  return (
    <div className="view settings">
      <section className="card">
        <h2>Daily limits</h2>
        <CapInput bucket="acceptIgnore" label="Accept and ignore per day" settings={settings} />
        <CapInput bucket="withdraw" label="Withdrawals per day" settings={settings} />
        <p className="muted">Limits reset at local midnight. Lower is safer.</p>
        {props.cooldownUntil > props.now && (
          <p className="notice bad">
            Cooling down until {new Date(props.cooldownUntil).toLocaleString()} because LinkedIn
            asked to slow down.
          </p>
        )}
      </section>

      <section className="card">
        <h2>Keywords</h2>
        <div className="chips">
          {settings.keywords.map((k) => (
            <button
              key={k}
              type="button"
              className="chip"
              title="Remove"
              onClick={() => save({ keywords: settings.keywords.filter((w) => w !== k) })}
            >
              {k} ×
            </button>
          ))}
        </div>
        <button
          type="button"
          className="link"
          onClick={() => save({ keywords: [...DEFAULT_KEYWORDS] })}
        >
          Reset to defaults
        </button>
      </section>

      <section className="card">
        <h2>Protected people</h2>
        <p>{settings.protectedUrns.length} people are never included in bulk actions.</p>
        <button
          type="button"
          className="link"
          disabled={!settings.protectedUrns.length}
          onClick={() => save({ protectedUrns: [] })}
        >
          Clear protect list
        </button>
      </section>

      <section className="card">
        <h2>Withdraw method</h2>
        <p>
          {props.withdrawMethod?.verified
            ? METHOD_LABEL[props.withdrawMethod.method]
            : 'Not learned yet. The first withdrawal tries each method and checks it worked.'}
        </p>
        {props.withdrawMethod && (
          <button type="button" className="link" onClick={() => store.set('withdrawMethod', null)}>
            Forget and test again
          </button>
        )}
      </section>

      {props.diagnostics && (
        <section className="card">
          <h2>Last problem report</h2>
          <p className="muted">Safe to paste in a public GitHub issue: it holds no names or ids.</p>
          <pre className="diagnostics">{JSON.stringify(props.diagnostics, null, 2)}</pre>
          <button
            type="button"
            className="link"
            onClick={() =>
              void navigator.clipboard.writeText(JSON.stringify(props.diagnostics, null, 2))
            }
          >
            Copy
          </button>
        </section>
      )}

      <section className="card muted">
        <h2>Privacy</h2>
        <p>
          InviteSweep stores its job, settings and history only in this browser and talks only to
          linkedin.com, as you. Uninstalling removes everything.
        </p>
        <p>Version {props.version}</p>
      </section>
    </div>
  );
}
