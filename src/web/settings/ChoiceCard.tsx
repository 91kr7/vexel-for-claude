import type { ReactNode } from 'react';

interface ChoiceCardProps {
  name: string;
  label: string;
  preview: ReactNode;
  checked: boolean;
  onChoose: () => void;
}

export function ChoiceCard({ name, label, preview, checked, onChoose }: ChoiceCardProps) {
  return (
    <label className={checked ? 'settings-card checked' : 'settings-card'}>
      <input type="radio" className="settings-card-input" name={name} checked={checked} onChange={onChoose} />
      <span className="settings-card-preview" aria-hidden="true">
        {preview}
      </span>
      <span className="settings-card-label">{label}</span>
    </label>
  );
}
