import { useRef, useState } from 'react';
import { EllipsisIcon, HistoryIcon, PlusIcon, StarIcon } from '../icons/Icons';
import { ActionMenu, MenuItem } from '../menu/ActionMenu';
import { ExitPresence } from '../motion/ExitPresence';
import { folderNameOf } from '../sessions/Avatar';
import { ProjectRemoveButton } from './ProjectRemoveButton';
import type { Project } from './project-list-store';

interface ProjectMenuProps {
  project: Project;
  onNewSession: () => void;
  onResumeSession: () => void;
  onToggleFavorite: () => void;
  onRemoveFailedChange: (failed: boolean) => void;
}

export function ProjectMenu({ project, onNewSession, onResumeSession, onToggleFavorite, onRemoveFailedChange }: ProjectMenuProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const name = folderNameOf(project.folder);
  const label = `Actions for ${name}`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button project-menu-button"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <EllipsisIcon />
      </button>
      <ExitPresence>
        {open && (
          <ActionMenu title={name} buttonRef={buttonRef} onClose={() => setOpen(false)}>
            <MenuItem icon={<PlusIcon />} disabled={!project.available} onChoose={onNewSession}>
              New session
            </MenuItem>
            <MenuItem icon={<HistoryIcon />} onChoose={onResumeSession}>
              Resume a session
            </MenuItem>
            <MenuItem icon={<StarIcon />} onChoose={onToggleFavorite}>
              {project.favorite ? 'Remove from favorites' : 'Add to favorites'}
            </MenuItem>
            <ProjectRemoveButton folder={project.folder} onFailedChange={onRemoveFailedChange} />
          </ActionMenu>
        )}
      </ExitPresence>
    </>
  );
}
