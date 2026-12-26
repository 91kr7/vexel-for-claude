export type ProjectFilter = 'all' | 'favorites';

const FILTERS: readonly { filter: ProjectFilter; name: string }[] = [
  { filter: 'all', name: 'All' },
  { filter: 'favorites', name: 'Favorites' },
];

interface ProjectFilterBarProps {
  filter: ProjectFilter;
  onChoose: (filter: ProjectFilter) => void;
}

export function ProjectFilterBar({ filter: chosen, onChoose }: ProjectFilterBarProps) {
  return (
    <div className="filter-chips" role="group" aria-label="Filter Projects">
      {FILTERS.map(({ filter, name }) => (
        <button key={filter} type="button" className="filter-chip" aria-pressed={chosen === filter} onClick={() => onChoose(filter)}>
          {name}
        </button>
      ))}
    </div>
  );
}
