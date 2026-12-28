import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AreaState } from '../feedback/AreaState';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { HideListButton } from '../HideListButton';
import { FolderIcon, SearchIcon, XIcon } from '../icons/Icons';
import { useListCascade } from '../motion/list-cascade';
import { Avatar, folderNameOf } from '../sessions/Avatar';
import { RelativeTime } from '../sessions/RelativeTime';
import { ProjectFavoriteButton, type ProjectFavoriteHandle } from './ProjectFavoriteButton';
import { type ProjectFilter, ProjectFilterBar } from './ProjectFilterBar';
import { ProjectMenu } from './ProjectMenu';
import { type Project, type ProjectListStore, useProjectList } from './project-list-store';

type ChooseProject = (project: Project) => void;

function nearestShownFolder(previous: Project[], left: string, shown: Project[]): string | undefined {
  const index = previous.findIndex((project) => project.folder === left);
  if (index < 0) return undefined;
  const shownFolders = new Set(shown.map((project) => project.folder));
  const isShown = (project: Project) => shownFolders.has(project.folder);
  return (previous.slice(index + 1).find(isShown) ?? previous.slice(0, index).reverse().find(isShown))?.folder;
}

function noMatchTitle(query: string, filter: ProjectFilter): string {
  if (filter === 'all') return `No projects match "${query}"`;
  return query === '' ? 'No favorite projects' : `No favorite projects match "${query}"`;
}

interface ProjectRowProps {
  project: Project;
  onChoose?: ChooseProject | undefined;
  onResume?: (() => void) | undefined;
}

function ProjectRow({ project, onChoose, onResume }: ProjectRowProps) {
  const favoriteRef = useRef<ProjectFavoriteHandle>(null);
  const [removeFailed, setRemoveFailed] = useState(false);
  const choose = () => {
    if (project.available) onChoose?.(project);
  };
  return (
    <>
      <button
        type="button"
        className={project.available ? 'project-row' : 'project-row unavailable'}
        aria-disabled={project.available ? undefined : true}
        onClick={choose}
      >
        <Avatar folder={project.folder} />
        <span className="project-row-text">
          <span className="project-row-heading">
            <span className="project-row-name">{folderNameOf(project.folder)}</span>
            <span className="project-row-star-slot" aria-hidden="true" />
          </span>
          <span className="project-row-path">{project.folder}</span>
          {!project.available && <span className="project-row-missing">Folder not found</span>}
          <span className="project-row-time">
            <span className="visually-hidden">Last activity </span>
            <RelativeTime iso={project.lastActivity} className="list-number" />
          </span>
        </span>
      </button>
      <ProjectFavoriteButton ref={favoriteRef} folder={project.folder} favorite={project.favorite} />
      <ProjectMenu
        project={project}
        onNewSession={choose}
        onResumeSession={() => onResume?.()}
        onToggleFavorite={() => favoriteRef.current?.toggle()}
        onRemoveFailedChange={setRemoveFailed}
      />
      {removeFailed && <ErrorMessage className="entry-favorite-error">Could not remove the project.</ErrorMessage>}
    </>
  );
}

interface ProjectListProps {
  store?: ProjectListStore;
  filter?: ProjectFilter;
  onFilter?: (filter: ProjectFilter) => void;
  onChoose?: ChooseProject;
  /** "Resume a session" in the menu of a project. */
  onResume?: () => void;
  onHide?: () => void;
}

export function ProjectList({ store, filter = 'all', onFilter, onChoose, onResume, onHide }: ProjectListProps) {
  const state = useProjectList(store);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const allProjects = state.kind === 'ready' ? state.projects : undefined;
  const projects = useMemo(() => {
    const text = query.toLowerCase();
    return allProjects?.filter((project) => (filter === 'all' || project.favorite) && project.folder.toLowerCase().includes(text));
  }, [allProjects, query, filter]);
  const { cascadeOf, endCascade } = useListCascade(projects?.map((project) => project.folder));
  const changeQuery = (text: string) => {
    endCascade();
    setQuery(text);
  };
  const areaRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focused = useRef<{ folder: string; element: HTMLElement } | undefined>(undefined);
  const shownProjects = useRef(projects);

  // A row that leaves the list, or that moves in it, loses the focus.
  useLayoutEffect(() => {
    const previous = shownProjects.current;
    shownProjects.current = projects;
    const lost = focused.current;
    if (lost === undefined || previous === undefined || projects === undefined) return;
    if (document.activeElement !== null && document.activeElement !== document.body) return;
    if (projects.some((project) => project.folder === lost.folder)) {
      if (lost.element.isConnected) lost.element.focus();
      return;
    }
    focused.current = undefined;
    const target = nearestShownFolder(previous, lost.folder, projects);
    const targetIndex = projects.findIndex((project) => project.folder === target);
    const row = listRef.current?.children[targetIndex]?.querySelector<HTMLElement>('.project-row');
    (row ?? areaRef.current)?.focus();
  }, [projects]);

  return (
    <>
      <div className="list-panel-title">
        <h1 className="list-panel-heading">Projects</h1>
        <HideListButton onHide={onHide} />
      </div>
      {allProjects !== undefined && allProjects.length > 0 && (
        <div className="search-field">
          <SearchIcon />
          <input
            ref={searchRef}
            className="field-input search-field-input project-search-input"
            type="text"
            value={query}
            placeholder="Search projects"
            aria-label="Search projects"
            onChange={(event) => changeQuery(event.target.value)}
          />
          {query !== '' && (
            <button
              type="button"
              className="search-field-clear"
              aria-label="Clear Search"
              title="Clear Search"
              onClick={() => {
                changeQuery('');
                searchRef.current?.focus();
              }}
            >
              <XIcon />
            </button>
          )}
        </div>
      )}
      {allProjects !== undefined && allProjects.length > 0 && (
        <ProjectFilterBar
          filter={filter}
          onChoose={(next) => {
            endCascade();
            onFilter?.(next);
          }}
        />
      )}
      <div className="project-list list-scroll" ref={areaRef} tabIndex={-1}>
        {state.kind === 'loading' ? (
          <AreaState kind="loading" size="compact" title="Loading…" />
        ) : state.kind === 'error' ? (
          <AreaState kind="error" size="compact" title="Could not load the projects." />
        ) : state.projects.length === 0 ? (
          <AreaState kind="empty" size="compact" title="No projects yet" icon={<FolderIcon />} />
        ) : projects === undefined || projects.length === 0 ? (
          <AreaState kind="empty" size="compact" title={noMatchTitle(query, filter)} icon={<FolderIcon />} />
        ) : (
          <ul
            ref={listRef}
            onBlur={(event) => {
              const next = event.relatedTarget;
              // No blur comes here when React removes or moves the row; without `hasFocus` the window lost the focus, not the row.
              if (next === null ? document.hasFocus() : !event.currentTarget.contains(next)) focused.current = undefined;
            }}
          >
            {projects.map((project) => {
              const cascade = cascadeOf(project.folder);
              return (
                <li
                  key={project.folder}
                  className={cascade ? `star-host ${cascade.className}` : 'star-host'}
                  style={cascade?.style}
                  onFocus={(event) => (focused.current = { folder: project.folder, element: event.target })}
                >
                  <ProjectRow project={project} onChoose={onChoose} onResume={onResume} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
