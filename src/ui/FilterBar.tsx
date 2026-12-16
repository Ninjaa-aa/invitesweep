import { useState } from 'react';
import type { FilterSpec } from '../core/filters';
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
  onChange(spec: FilterSpec): void;
  onAddKeyword(word: string): void;
}) {
  const { spec, onChange } = props;
  const [custom, setCustom] = useState('');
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
        {props.keywords.map((word) => {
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
    </section>
  );
}
