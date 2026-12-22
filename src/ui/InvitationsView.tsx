import { useMemo, useState } from 'react';
import { applyFilters, EMPTY_FILTER, type FilterSpec } from '../core/filters';
import { removeSaved, upsertSaved } from '../core/saved-filters';
import type { Settings } from '../core/settings';
import { actionsFor, type ActionKind, type Direction, type Invitation } from '../core/types';
import type { ListReply } from '../messaging/protocol';
import * as store from '../storage/store';
import { sendToTab } from './api';
import { FilterBar } from './FilterBar';
import { ACTION_LABEL } from './format';
import { InvitationList } from './InvitationList';

const LIST_ERRORS: Record<Exclude<ListReply, { ok: true }>['error'], string> = {
  'signed-out': 'You seem to be signed out of LinkedIn. Sign in and try again.',
  'rate-limited': 'InviteSweep is cooling down after LinkedIn asked it to slow down. Try later.',
  'linkedin-changed':
    'LinkedIn changed something InviteSweep relies on. See Settings for diagnostics.',
  http: 'LinkedIn did not answer. Check your connection and try again.',
  busy: 'A job is running. Try again when it ends.',
};

export function InvitationsView(props: {
  dir: Direction;
  tabId: number;
  settings: Settings;
  now: number;
  jobActive: boolean;
  /** Bumped by the app when a job starts, to clear the selection. */
  selectionEpoch: number;
  /** People a real job already handled; hidden until the next refresh. */
  handledIds: ReadonlySet<string>;
  onAction(action: ActionKind, rows: Invitation[]): void;
}) {
  const { dir, settings } = props;
  const [items, setItems] = useState<Invitation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spec, setSpec] = useState<FilterSpec>(EMPTY_FILTER);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [epoch, setEpoch] = useState(props.selectionEpoch);
  if (epoch !== props.selectionEpoch) {
    setEpoch(props.selectionEpoch);
    setSelected(new Set());
  }

  const protectedUrns = useMemo(() => new Set(settings.protectedUrns), [settings.protectedUrns]);
  const { handledIds } = props;
  const people = useMemo(
    () => (items ?? []).filter((i) => i.kind === 'connection' && !handledIds.has(i.id)),
    [items, handledIds],
  );
  const others = useMemo(() => (items ?? []).filter((i) => i.kind !== 'connection'), [items]);
  const { matched, protectedMatches } = useMemo(
    () => applyFilters(people, spec, protectedUrns, props.now),
    // Recompute when filters or data change, not on every clock tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, spec, protectedUrns],
  );
  const selectedRows = matched.filter((r) => selected.has(r.id));
  const allSelected = matched.length > 0 && selectedRows.length === matched.length;

  const load = async () => {
    setLoading(true);
    setError(null);
    const reply = await sendToTab<ListReply>(props.tabId, { type: 'list', dir });
    setLoading(false);
    if (!reply) return setError('The LinkedIn tab did not answer. Reload it and try again.');
    if (!reply.ok) return setError(LIST_ERRORS[reply.error]);
    setItems(reply.items);
    setSelected(new Set());
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const protect = async (memberUrn: string) => {
    await store.updateSettings((current) => {
      const set = new Set(current.protectedUrns);
      if (set.has(memberUrn)) set.delete(memberUrn);
      else set.add(memberUrn);
      return { ...current, protectedUrns: [...set] };
    });
    setSelected((s) => {
      const next = new Set(s);
      people.forEach(
        (p) => p.kind === 'connection' && p.memberUrn === memberUrn && next.delete(p.id),
      );
      return next;
    });
  };

  const addKeyword = async (word: string) => {
    await store.updateSettings((current) =>
      current.keywords.some((k) => k.toLowerCase() === word.toLowerCase())
        ? current
        : { ...current, keywords: [...current.keywords, word] },
    );
  };

  const saveFilter = (name: string, current: FilterSpec) =>
    store.updateSettings((s) => ({
      ...s,
      savedFilters: upsertSaved(s.savedFilters, name, current),
    }));

  const deleteFilter = (name: string) =>
    store.updateSettings((s) => ({ ...s, savedFilters: removeSaved(s.savedFilters, name) }));

  if (items === null) {
    return (
      <div className="start">
        <p>
          {dir === 'received'
            ? 'Load your received invitations to search and filter them.'
            : 'Load the invitations you sent to search and filter them.'}
        </p>
        <button type="button" className="primary" disabled={loading} onClick={load}>
          {loading ? 'Loading…' : 'Load invitations'}
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  return (
    <div className="view">
      <FilterBar
        dir={dir}
        spec={spec}
        keywords={settings.keywords}
        saved={settings.savedFilters}
        onChange={setSpec}
        onAddKeyword={addKeyword}
        onSaveFilter={saveFilter}
        onDeleteFilter={deleteFilter}
      />

      <div className="summary">
        <label>
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() =>
              setSelected(allSelected ? new Set() : new Set(matched.map((r) => r.id)))
            }
          />{' '}
          {matched.length} of {people.length} match
          {protectedMatches.length > 0 && ` (${protectedMatches.length} protected)`}
        </label>
        <button type="button" className="link" disabled={loading} onClick={load}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      <InvitationList
        rows={matched}
        selected={selected}
        protectedUrns={protectedUrns}
        now={props.now}
        onToggle={toggle}
        onProtect={protect}
      />

      {dir === 'received' && others.length > 0 && (
        <details className="others">
          <summary>
            {others.length} page and other invitations (InviteSweep leaves these alone)
          </summary>
          <ul>
            {others.map((o) => (
              <li key={o.id}>{'title' in o ? o.title : ''}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="actions">
        {actionsFor(dir).map((action) => (
          <button
            key={action}
            type="button"
            className={
              action === 'accept' ? 'primary' : action === 'withdraw' ? 'danger' : 'secondary'
            }
            disabled={!selectedRows.length || props.jobActive}
            onClick={() => props.onAction(action, selectedRows)}
          >
            {ACTION_LABEL[action].verb} {selectedRows.length || ''}
          </button>
        ))}
      </div>
    </div>
  );
}
