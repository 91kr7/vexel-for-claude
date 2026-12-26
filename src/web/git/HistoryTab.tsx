import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { CommitGraph, type Commit as GraphCommit, type GraphStyle } from 'commit-graph';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { usePhoneLayout } from '../phone-layout';
import { CommitDetail } from './CommitDetail';
import { firstLineOf, formatCommitDate } from './commit-format';
import type { RepositoryCommit } from './history-merge';
import type { BranchInfo } from './repository-lookup-store';

const LANE_TOKENS = ['--accent-primary', '--emerald-400', '--amber-400', '--rose-400', '--accent-secondary', '--orange-400'];
const FALLBACK_COLOR = '#808080';

/** Height of a commit row in px; the graph puts one commit per row. */
const ROW_HEIGHT = 28;
const PHONE_ROW_HEIGHT = 44;
const NODE_RADIUS = 2;

const Graph = memo(CommitGraph);
const NO_BRANCH_HEADS: [] = [];

/**
 * The lane colours as concrete `rgb(...)` values: commit-graph parses them, so `var(...)` cannot reach it.
 * Read again when an attribute of the root element (theme, look) changes.
 */
function useLaneColors(ref: RefObject<HTMLElement | null>, mounted: boolean): string[] | undefined {
  const [colors, setColors] = useState<string[]>();
  useLayoutEffect(() => {
    const host = ref.current;
    if (host === null) return;
    const resolve = () => {
      const probe = document.createElement('span');
      probe.hidden = true;
      host.appendChild(probe);
      const next = LANE_TOKENS.map((token) => {
        probe.style.color = `var(${token})`;
        const color = getComputedStyle(probe).color;
        return /^(rgb\(|#)/.test(color) ? color : FALLBACK_COLOR;
      });
      probe.remove();
      setColors((current) => (current?.join() === next.join() ? current : next));
    };
    resolve();
    const observer = new MutationObserver(resolve);
    observer.observe(document.documentElement, { attributes: true });
    return () => observer.disconnect();
  }, [ref, mounted]);
  return colors;
}

/** Graph id of a commit: the hash qualified by its repository, so no line joins two repositories. */
const graphId = (root: string, hash: string) => `${root}\0${hash}`;

/**
 * The data of commit-graph. Dates that count down keep it in the order of the list, one commit per row;
 * message and author stay empty, the rows show them. Each parent not loaded yet gets a placeholder after the
 * last commit, so its line runs past the last row, where the list clips the drawing.
 */
function toGraphCommits(commits: RepositoryCommit[]): GraphCommit[] {
  const loaded = new Set(commits.map(({ root, commit }) => graphId(root, commit.hash)));
  const missing = new Set<string>();
  for (const { root, commit } of commits) {
    for (const parent of commit.parents ?? []) if (!loaded.has(graphId(root, parent))) missing.add(graphId(root, parent));
  }
  const nodes = [
    ...commits.map(({ root, commit }) => ({ sha: graphId(root, commit.hash), parents: (commit.parents ?? []).map((parent) => graphId(root, parent)) })),
    ...[...missing].map((sha) => ({ sha, parents: [] })),
  ];
  return nodes.map(({ sha, parents }, index) => ({
    sha,
    commit: { author: { name: '', date: nodes.length - index }, message: '' },
    parents: parents.map((parent) => ({ sha: parent })),
  }));
}

/** A covered repository as the History tab shows it. */
export interface HistoryRepository {
  root: string;
  name: string;
  /** CSS colour of its mark. */
  color: string;
  /** Its branch; the name, or "detached", labels its newest commit. */
  branch?: BranchInfo;
}

interface HistoryTabProps {
  /** The repositories shown. */
  repositories: readonly HistoryRepository[];
  /** Each row shows the name of its repository; default: more than one repository. */
  several?: boolean;
  commits: RepositoryCommit[];
  hasMore: boolean;
  loadingMore: boolean;
  moreError?: string;
  onLoadMore: () => void;
}

const tipLabelOf = (branch: BranchInfo | undefined) => (branch === undefined ? undefined : branch.kind === 'branch' ? branch.name : 'detached');

export function HistoryTab({ repositories, several = repositories.length > 1, commits, hasMore, loadingMore, moreError, onLoadMore }: HistoryTabProps) {
  const [selected, setSelected] = useState<RepositoryCommit>();
  const openerRef = useRef<HTMLButtonElement>();
  const returnFocusRef = useRef(false);
  const rowHeight = usePhoneLayout() ? PHONE_ROW_HEIGHT : ROW_HEIGHT;
  if (selected !== undefined && !commits.some(({ root, commit }) => root === selected.root && commit.hash === selected.commit.hash)) setSelected(undefined);
  const listRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<HTMLDivElement>(null);
  const colors = useLaneColors(listRef, commits.length > 0);
  const graphCommits = useMemo(() => toGraphCommits(commits), [commits]);
  const graphStyle = useMemo<GraphStyle | undefined>(
    () => colors && { commitSpacing: rowHeight, branchSpacing: 12, nodeRadius: NODE_RADIUS, branchColors: colors },
    [colors, rowHeight],
  );
  const [graphWidth, setGraphWidth] = useState(0);
  useLayoutEffect(() => {
    setGraphWidth(Number(graphRef.current?.querySelector('svg')?.getAttribute('width') ?? 0));
  }, [graphCommits, graphStyle]);
  useEffect(() => {
    if (selected !== undefined || !returnFocusRef.current) return;
    returnFocusRef.current = false;
    openerRef.current?.focus({ preventScroll: true });
  }, [selected]);
  const back = () => {
    returnFocusRef.current = true;
    setSelected(undefined);
  };
  const byRoot = useMemo(() => new Map(repositories.map((repository) => [repository.root, repository])), [repositories]);
  const tips = new Set<string>();

  if (commits.length === 0) return <p className="git-explorer-message">No commits yet</p>;
  return (
    <>
      {/* Hidden, not unmounted, so the list keeps its scroll while a commit is open. */}
      <div className="history-tab" hidden={selected !== undefined}>
        <div
          className="history-graph-list"
          ref={listRef}
          style={
            {
              '--history-graph-width': `${graphWidth}px`,
              '--history-graph-top': `${rowHeight / 2 - 4 * NODE_RADIUS}px`,
              '--history-row-height': `${rowHeight}px`,
            } as CSSProperties
          }
        >
          <div className="history-graph" ref={graphRef} aria-hidden="true">
            {graphStyle !== undefined && <Graph commits={graphCommits} branchHeads={NO_BRANCH_HEADS} graphStyle={graphStyle} />}
          </div>
          <ul className="history-list" aria-label="Commits">
            {commits.map((entry) => {
              const { root, commit } = entry;
              const repository = byRoot.get(root);
              const tip = !tips.has(root);
              tips.add(root);
              const tipLabel = tip ? tipLabelOf(repository?.branch) : undefined;
              return (
                <li key={graphId(root, commit.hash)}>
                  <button
                    type="button"
                    className="history-commit list-row"
                    onClick={(event) => {
                      openerRef.current = event.currentTarget;
                      setSelected(entry);
                    }}
                  >
                    <span className="history-commit-hash list-number">{commit.shortHash}</span>
                    {several && repository !== undefined && (
                      <span className="history-commit-repository" title={repository.root}>
                        <span className="git-repository-mark" style={{ backgroundColor: repository.color }} aria-hidden="true" />
                        {repository.name}
                      </span>
                    )}
                    {tipLabel !== undefined && <span className="history-branch-label">{tipLabel}</span>}
                    <span className="history-commit-subject" title={firstLineOf(commit.message)}>
                      {firstLineOf(commit.message)}
                    </span>
                    <span className="history-commit-author" title={commit.author}>
                      {commit.author}
                    </span>
                    <span className="history-commit-date list-number">{formatCommitDate(commit.date)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {moreError !== undefined && <ErrorMessage className="git-explorer-error">{moreError}</ErrorMessage>}
        {hasMore && (
          <div className="history-more">
            <button type="button" className="button-neutral" disabled={loadingMore} onClick={onLoadMore}>
              {loadingMore ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
      {selected !== undefined && (
        <CommitDetail key={graphId(selected.root, selected.commit.hash)} root={selected.root} commit={selected.commit} onBack={back} />
      )}
    </>
  );
}
