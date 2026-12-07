import { useState } from 'react';
import { SunMoon } from 'lucide-react';

export function Appearance() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'system');
  function choose(value: string) {
    setTheme(value);
    if (value === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem('tutti.appearance', value);
    } catch {
      /* The preference still applies for this visit. */
    }
  }
  return (
    <label className="appearance">
      <SunMoon size={18} aria-hidden="true" />
      <select aria-label="Appearance" value={theme} onChange={(event) => choose(event.target.value)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
