import { useId } from 'react';
import { type Theme, type ThemeStore, useTheme } from '../theme/theme-store';
import { ChoiceCard } from './ChoiceCard';

const CHOICES: { theme: Theme; label: string }[] = [
  { theme: 'light', label: 'Light' },
  { theme: 'dark', label: 'Dark' },
  { theme: 'dark-blue', label: 'Dark Blue' },
];

function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <span className={`theme-preview theme-preview-${theme}`}>
      <span className="theme-preview-bar" />
      <span className="theme-preview-list" />
      <span className="theme-preview-panel" />
    </span>
  );
}

export function ThemeSection({ store }: { store?: ThemeStore }) {
  const { theme, setTheme } = useTheme(store);
  const name = useId();
  return (
    <fieldset className="settings-choice">
      <legend className="settings-group-title">Theme</legend>
      <div className="settings-cards">
        {CHOICES.map((choice) => (
          <ChoiceCard
            key={choice.theme}
            name={name}
            label={choice.label}
            preview={<ThemePreview theme={choice.theme} />}
            checked={theme === choice.theme}
            onChoose={() => {
              if (theme !== choice.theme) setTheme(choice.theme);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
