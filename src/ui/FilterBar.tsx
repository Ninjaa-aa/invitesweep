import { useState } from 'react';
import type { FilterSpec } from '../core/filters';
import {
  MAX_SAVED_FILTERS,
  MAX_SAVED_NAME,
  applySaved,
  hasSavableFilter,
  matchingSaved,
  type SavedFilter,
} from '../core/saved-filters';
import type { Direction } from '../core/types';

const AGE_OPTIONS: { label: string; days: number | null }[] = [
  { label: 'Any age', days: null },
  { label: 'Older than 1 week', days: 7 },
  { label: 'Older than 2 weeks', days: 14 },
  { label: 'Older than 1 month', days: 30 },
  { label: 'Older than 3 months', days: 90 },
];

type ChipState = 'off' | 'include' | 'exclude';

function chipState(spec: FilterSpec, word: string): ChipState {
  if (spec.include.includes(word)) return 'include';
  if (spec.exclude.includes(word)) return 'exclude';
  return 'off';
}

/** Cycles a keyword chip: off → include → exclude → off. */
function cycle(spec: FilterSpec, word: string): FilterSpec {
  const state = chipState(spec, word);
  const include = spec.include.filter((w) => w !== word);
  const exclude = spec.exclude.filter((w) => w !== word);
  if (state === 'off') include.push(word);
  if (state === 'include') exclude.push(word);
  return { ...spec, include, exclude };
}

export function FilterBar(props: {
  dir: Direction;
  spec: FilterSpec;
  keywords: string[];
  saved: SavedFilter[];
  onChange(spec: FilterSpec): void;
  onAddKeyword(word: string): void;
  onSaveFilter(name: string, spec: FilterSpec): void;
  onDeleteFilter(name: string): void;
}) {
  const { spec, onChange, saved } = props;
  const [custom, setCustom] = useState('');
  // Keywords from a saved filter stay visible even if their chip was removed in Settings.
  const chips = [
    ...props.keywords,
    ...[...spec.include, ...spec.exclude].filter((w) => !props.keywords.includes(w)),
  ];
  const customDays = AGE_OPTIONS.some((o) => o.days === spec.minAgeDays)
    ? ''
    : String(spec.minAgeDays ?? '');

  const addCustom = () => {
    const word = custom.trim();
    if (!word) return;
    props.onAddKeyword(word);
    onChange({ ...spec, include: [...new Set([...spec.include, word])] });
    setCustom('');
  };

  return (
    <section className="filters" aria-label="Filters">
      <input
        type="search"
        className="search"
        placeholder="Search by name"
        value={spec.nameQuery}
        onChange={(e) => onChange({ ...spec, nameQuery: e.target.value })}
      />

      <div className="chips" role="group" aria-label="Headline keywords">
        {chips.map((word) => {
          const state = chipState(spec, word);
          return (
            <button
              key={word}
              type="button"
              className={`chip chip-${state}`}
              aria-pressed={state !== 'off'}
              title="Click: only these. Again: hide these. Again: off."
              onClick={() => onChange(cycle(spec, word))}
            >
              {state === 'exclude' ? `not ${word}` : word}
            </button>
          );
        })}
        <form
          className="chip-add"
          onSubmit={(e) => {
            e.preventDefault();
            addCustom();
          }}
        >
          <input
            value={custom}
            placeholder="Add keyword"
            aria-label="Add a headline keyword"
            onChange={(e) => setCustom(e.target.value)}
          />
        </form>
      </div>

      <div className="row-controls">
        <select
          aria-label="Invitation age"
          value={customDays ? 'custom' : String(spec.minAgeDays)}
          onChange={(e) => {
            const v = e.target.value;
            onChange({
              ...spec,
              minAgeDays: v === 'null' ? null : v === 'custom' ? 60 : Number(v),
            });
          }}
        >
          {AGE_OPTIONS.map((o) => (
            <option key={o.label} value={String(o.days)}>
              {o.label}
            </option>
          ))}
          <option value="custom">Older than… days</option>
        </select>
        {customDays && (
          <input
            type="number"
            min={1}
            className="days"
            aria-label="Minimum age in days"
            value={customDays}
            onChange={(e) =>
              onChange({ ...spec, minAgeDays: Math.max(1, Number(e.target.value) || 1) })
            }
          />
        )}
        <select
          aria-label="Note"
          value={spec.note}
          onChange={(e) => onChange({ ...spec, note: e.target.value as FilterSpec['note'] })}
        >
          <option value="any">With or without note</option>
          <option value="yes">With a note</option>
          <option value="no">Without a note</option>
        </select>
      </div>

      <SavedFilters
        spec={spec}
        saved={saved}
        onApply={(f) => onChange(applySaved(spec, f))}
        onSave={(name) => props.onSaveFilter(name, spec)}
        onDelete={props.onDeleteFilter}
      />
    </section>
  );
}

function SavedFilters(props: {
  spec: FilterSpec;
  saved: SavedFilter[];
  onApply(filter: SavedFilter): void;
  onSave(name: string): void;
  onDelete(name: string): void;
}) {
  const { spec, saved } = props;
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const active = matchingSaved(saved, spec);
  const trimmed = name.trim();
  const isNew = !saved.some((f) => f.name.toLowerCase() === trimmed.toLowerCase());
  const full = isNew && saved.length >= MAX_SAVED_FILTERS;

  const finish = () => {
    setNaming(false);
    setName('');
  };

  return (
    <div className="saved" role="group" aria-label="Saved filters">
      <select
        aria-label="Saved filters"
        value={active?.name ?? ''}
        disabled={saved.length === 0}
        onChange={(e) => {
          const pick = saved.find((f) => f.name === e.target.value);
          if (pick) props.onApply(pick);
        }}
      >
        <option value="">{saved.length ? 'Saved filters' : 'No saved filters yet'}</option>
        {saved.map((f) => (
          <option key={f.name} value={f.name}>
            {f.name}
          </option>
        ))}
      </select>

      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!trimmed || full) return;
            props.onSave(trimmed);
            finish();
          }}
        >
          <input
            autoFocus
            value={name}
            maxLength={MAX_SAVED_NAME}
            placeholder="Name, e.g. Recruiters"
            aria-label="Name for this filter"
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="link" disabled={!trimmed || full}>
            {isNew ? 'Save' : 'Replace'}
          </button>
          <button type="button" className="link" onClick={finish}>
            Cancel
          </button>
        </form>
      ) : active ? (
        <button type="button" className="link" onClick={() => props.onDelete(active.name)}>
          Delete
        </button>
      ) : (
        <button
          type="button"
          className="link"
          disabled={!hasSavableFilter(spec)}
          title={
            hasSavableFilter(spec)
              ? 'Save these filters to reuse them later'
              : 'Pick a keyword, age or note filter first'
          }
          onClick={() => setNaming(true)}
        >
          Save filter
        </button>
      )}
      {naming && full && (
        <p className="muted saved-note">
          You can keep up to {MAX_SAVED_FILTERS} saved filters. Delete one first.
        </p>
      )}
    </div>
  );
}
