import { NetworkIcon } from '../icons/Icons';

interface SubagentsStripProps {
  open: boolean;
  onOpen: () => void;
}

export function SubagentsStrip({ open, onOpen }: SubagentsStripProps) {
  return (
    <button
      type="button"
      className="subagents-strip"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={(event) => {
        // iOS focuses no button on a tap, and the sheet gives the focus back to what had it.
        event.currentTarget.focus();
        onOpen();
      }}
    >
      <NetworkIcon />
      Subagents
      <span className="subagents-strip-hint" aria-hidden="true">
        Show
      </span>
    </button>
  );
}
