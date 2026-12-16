import type { Invitation } from '../core/types';
import { timeAgo } from './format';

export function InvitationList(props: {
  rows: Invitation[];
  selected: ReadonlySet<string>;
  protectedUrns: ReadonlySet<string>;
  now: number;
  onToggle(id: string): void;
  onProtect(memberUrn: string): void;
}) {
  if (!props.rows.length) return <p className="empty">Nobody matches these filters.</p>;
  return (
    <ul className="list">
      {props.rows.map((inv) => {
        if (inv.kind !== 'connection') return null;
        const isProtected = props.protectedUrns.has(inv.memberUrn);
        return (
          <li key={inv.id} className={`item ${isProtected ? 'item-protected' : ''}`}>
            <label className="item-main">
              <input
                type="checkbox"
                checked={props.selected.has(inv.id)}
                disabled={isProtected}
                onChange={() => props.onToggle(inv.id)}
              />
              <span className="item-text">
                <span className="name">{inv.name}</span>
                <span className="headline">{inv.headline || 'No headline'}</span>
                <span className="meta">
                  {timeAgo(inv.sentAt, props.now)}
                  {inv.mutualCount !== null && ` · ${inv.mutualCount} mutual`}
                  {inv.hasNote && ' · has a note'}
                </span>
              </span>
            </label>
            <button
              type="button"
              className="link"
              onClick={() => props.onProtect(inv.memberUrn)}
              title={isProtected ? 'Allow bulk actions again' : 'Never include in bulk actions'}
            >
              {isProtected ? 'Unprotect' : 'Protect'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
