import { PanelLeftCloseIcon } from './icons/Icons';

const NAME = 'Hide the list';

export function HideListButton({ onHide }: { onHide?: (() => void) | undefined }) {
  return (
    <button type="button" className="icon-button hide-list-button" aria-label={NAME} title={NAME} onClick={onHide}>
      <PanelLeftCloseIcon />
    </button>
  );
}
