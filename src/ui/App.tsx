import { useMemo, useState } from 'react';
import { browser } from 'wxt/browser';
import { currentUsage, remainingToday } from '../core/job';
import type { ActionKind, Direction, Invitation } from '../core/types';
import type { CommandReply } from '../messaging/protocol';
import * as store from '../storage/store';
import { openTab, reloadTab, sendToTab } from './api';
import { HistoryView } from './HistoryView';
import { useNow, useStored, useTabStatus } from './hooks';
import { InvitationsView } from './InvitationsView';
import { JobPanel } from './JobPanel';
import { PreviewDialog } from './PreviewDialog';
import { FirstRun } from './RiskNotice';
import { SettingsView } from './SettingsView';

type View = Direction | 'history' | 'settings';
const VIEWS: { id: View; label: string }[] = [
  { id: 'received', label: 'Received' },
  { id: 'sent', label: 'Sent' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

const EMPTY_IDS: ReadonlySet<string> = new Set();

interface Pending {
  action: ActionKind;
  dir: Direction;
  rows: Invitation[];
  tabId: number;
}

export function App() {
  const status = useTabStatus();
  const settings = useStored('settings');
  const job = useStored('job');
  const phase = useStored('phase');
  const usage = useStored('usage');
  const cooldownUntil = useStored('cooldownUntil') ?? 0;
  const history = useStored('history');
  const diagnostics = useStored('lastDiagnostics') ?? null;
  const withdrawMethod = useStored('withdrawMethod') ?? null;
  const accepted = useStored('firstRunAccepted');
  const now = useNow(1000);
  const [view, setView] = useState<View>('received');
  const [preview, setPreview] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [selectionEpoch, setSelectionEpoch] = useState(0);
  const handledIds = useMemo(
    () => new Set(job && !job.dryRun ? [...job.done, ...job.gone] : []),
    [job],
  );

  if (accepted === undefined || settings === undefined) return null;
  if (!accepted) {
    return (
      <div className="app">
        <header className="top">
          <h1>InviteSweep</h1>
        </header>
        <main>
          <FirstRun onAccept={() => void store.set('firstRunAccepted', true)} />
        </main>
      </div>
    );
  }

  const activeTabId = status.kind === 'ready' || status.kind === 'no-script' ? status.tabId : null;
  const jobActive =
    job != null && (job.state === 'running' || (status.kind === 'ready' && status.ping.running));

  const start = async (dryRun: boolean) => {
    if (!preview) return;
    setBusy(true);
    setStartError(null);
    const reply = await sendToTab<CommandReply>(preview.tabId, {
      type: 'start',
      action: preview.action,
      dir: preview.dir,
      dryRun,
      ids: preview.rows.map((r) => r.id),
    });
    setBusy(false);
    if (!reply) return setStartError('The LinkedIn tab did not answer. Reload it and try again.');
    if (!reply.ok) return setStartError(reply.error);
    setPreview(null);
    setSelectionEpoch((n) => n + 1);
  };

  const invitationsView = (dir: Direction) => {
    if (status.kind === 'loading') return <p className="muted">Looking for your LinkedIn tab…</p>;
    if (status.kind === 'not-linkedin')
      return <div className="notice">Open linkedin.com in this tab to use InviteSweep.</div>;
    if (status.kind === 'no-script')
      return (
        <div className="notice">
          <p>InviteSweep is not loaded in this tab yet.</p>
          <button type="button" className="primary" onClick={() => reloadTab(status.tabId)}>
            Reload this page
          </button>
        </div>
      );
    if (status.ping.tab !== dir)
      return (
        <div className="notice">
          <p>
            Open {dir === 'received' ? 'Received' : 'Sent'} invitations on LinkedIn to continue.
          </p>
          <button type="button" className="primary" onClick={() => openTab(status.tabId, dir)}>
            Open Manage invitations
          </button>
        </div>
      );
    return (
      <InvitationsView
        key={`${dir}-${status.tabId}`}
        dir={dir}
        tabId={status.tabId}
        settings={settings}
        now={now}
        jobActive={jobActive}
        selectionEpoch={selectionEpoch}
        handledIds={job?.dir === dir ? handledIds : EMPTY_IDS}
        onAction={(action, rows) => {
          setStartError(null);
          setPreview({ action, dir, rows, tabId: status.tabId });
        }}
      />
    );
  };

  return (
    <div className="app">
      <header className="top">
        <h1>InviteSweep</h1>
      </header>
      <nav className="tabs" role="tablist">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </nav>
      <main>
        {job && (view === 'received' || view === 'sent') && (
          <JobPanel
            job={job}
            phase={phase ?? null}
            activeTabId={activeTabId}
            cooldownUntil={cooldownUntil}
            diagnostics={diagnostics}
            now={now}
          />
        )}
        {(view === 'received' || view === 'sent') && invitationsView(view)}
        {view === 'history' && <HistoryView history={history ?? []} now={now} />}
        {view === 'settings' && (
          <SettingsView
            settings={settings}
            withdrawMethod={withdrawMethod}
            cooldownUntil={cooldownUntil}
            diagnostics={diagnostics}
            version={browser.runtime.getManifest().version}
            now={now}
          />
        )}
      </main>
      {preview && (
        <PreviewDialog
          action={preview.action}
          rows={preview.rows}
          remainingToday={remainingToday(
            currentUsage(usage ?? null, now),
            preview.action,
            settings.dailyCaps,
          )}
          busy={busy}
          error={startError}
          onConfirm={(dryRun) => void start(dryRun)}
          onCancel={() => setPreview(null)}
        />
      )}
    </div>
  );
}
