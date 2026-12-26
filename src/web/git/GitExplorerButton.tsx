import { GitBranchIcon } from '../icons/Icons';
import type { RepositoryLookupState } from './repository-lookup-store';

const NAME = 'Git Explorer';

/** Whether the session has a Git explorer to open. */
export function hasGitExplorer(lookup: RepositoryLookupState): boolean {
  return lookup.status === 'repositories' || lookup.status === 'error';
}

interface GitExplorerButtonProps {
  lookup: RepositoryLookupState;
  open: boolean;
  onToggle: () => void;
}

export function GitExplorerButton({ lookup, open, onToggle }: GitExplorerButtonProps) {
  if (!hasGitExplorer(lookup)) return null;
  return (
    <button
      type="button"
      className={open ? 'icon-button git-explorer-button open' : 'icon-button git-explorer-button'}
      aria-label={NAME}
      title={NAME}
      aria-expanded={open}
      onClick={onToggle}
    >
      <GitBranchIcon />
    </button>
  );
}
