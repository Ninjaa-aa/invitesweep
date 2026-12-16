import { useState } from 'react';
import type { ActionKind, Direction, Invitation } from '../core/types';
import { openTab, reloadTab } from './api';
import { useNow, useStored, useTabStatus } from './hooks';
import { InvitationsView } from './InvitationsView';

type View = Direction;

export function App(props: {
  onAction?(action: ActionKind, rows: Invitation[], tabId: number): void;
}) {
  const status = useTabStatus();
  const settings = useStored('settings');
  const now = useNow(30_000);
  const [view, setView] = useState<View>('received');

  return (
    <div className="app">
      <header className="top">
        <h1>InviteSweep</h1>
      </header>
      <nav className="tabs" role="tablist">
        {(['received', 'sent'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>
            {v === 'received' ? 'Received' : 'Sent'}
          </button>
        ))}
      </nav>
      <main>
        {status.kind === 'loading' && <p className="muted">Looking for your LinkedIn tab…</p>}
        {status.kind === 'not-linkedin' && (
          <div className="notice">Open linkedin.com in this tab to use InviteSweep.</div>
        )}
        {status.kind === 'no-script' && (
          <div className="notice">
            <p>InviteSweep is not loaded in this tab yet.</p>
            <button type="button" className="primary" onClick={() => reloadTab(status.tabId)}>
              Reload this page
            </button>
          </div>
        )}
        {status.kind === 'ready' && status.ping.tab !== view && (
          <div className="notice">
            <p>
              Open {view === 'received' ? 'Received' : 'Sent'} invitations on LinkedIn to continue.
            </p>
            <button type="button" className="primary" onClick={() => openTab(status.tabId, view)}>
              Open Manage invitations
            </button>
          </div>
        )}
        {status.kind === 'ready' && status.ping.tab === view && settings && (
          <InvitationsView
            key={`${view}-${status.tabId}`}
            dir={view}
            tabId={status.tabId}
            settings={settings}
            now={now}
            jobActive={status.ping.running}
            onAction={(action, rows) => props.onAction?.(action, rows, status.tabId)}
          />
        )}
      </main>
    </div>
  );
}
