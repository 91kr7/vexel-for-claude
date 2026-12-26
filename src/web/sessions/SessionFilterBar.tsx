import { StarIcon } from '../icons/Icons';
import type { SessionSummary } from './live-session-store';
import { countMatching, type SessionFilter } from './session-filter';

const COUNTED_FILTERS: readonly { filter: SessionFilter; name: string }[] = [
  { filter: 'all', name: 'All' },
  { filter: 'needs-input', name: 'Needs input' },
  { filter: 'running', name: 'Running' },
];

interface SessionFilterBarProps {
  /** Absent while the list loads: the filters then show no count. */
  sessions?: readonly SessionSummary[] | undefined;
  filter: SessionFilter;
  onChoose: (filter: SessionFilter) => void;
}

export function SessionFilterBar({ sessions, filter: chosen, onChoose }: SessionFilterBarProps) {
  return (
    <div className="filter-chips" role="group" aria-label="Filter Sessions">
      {COUNTED_FILTERS.map(({ filter, name }) => (
        <button key={filter} type="button" className="filter-chip" aria-pressed={chosen === filter} onClick={() => onChoose(filter)}>
          {sessions ? `${name} ${countMatching(sessions, filter)}` : name}
        </button>
      ))}
      <button
        type="button"
        className="filter-chip"
        aria-label="Favorites"
        title="Favorites"
        aria-pressed={chosen === 'favorites'}
        onClick={() => onChoose('favorites')}
      >
        <StarIcon filled />
      </button>
    </div>
  );
}
