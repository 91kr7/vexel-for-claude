import { XIcon } from '../icons/Icons';
import { MenuItem } from '../menu/ActionMenu';

interface ProjectRemoveButtonProps {
  folder: string;
  /** `false` when a request starts, `true` when it fails. The menu is closed by then: the row shows the error. */
  onFailedChange?: (failed: boolean) => void;
}

export function ProjectRemoveButton({ folder, onFailedChange }: ProjectRemoveButtonProps) {
  const remove = async () => {
    onFailedChange?.(false);
    try {
      const response = await fetch('/api/projects/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder }),
      });
      if (response.status !== 204) onFailedChange?.(true);
    } catch {
      onFailedChange?.(true);
    }
  };

  return (
    <MenuItem danger icon={<XIcon />} onChoose={() => void remove()}>
      Remove from the list
    </MenuItem>
  );
}
