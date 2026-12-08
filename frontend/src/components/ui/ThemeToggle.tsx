import { useState, useCallback } from 'react';

/**
 * Adds a temporary transition class to <html> during theme switch,
 * then removes it. Only transitions color/background/border — no layout or transform.
 */
function smoothSwitch(next: 'dark' | 'light') {
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.setAttribute('data-theme', next);
  root.style.colorScheme = next;
  localStorage.setItem('aidd_theme', next);
  // Remove transition class after animation completes
  setTimeout(() => root.classList.remove('theme-switching'), 500);
}

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    (document.documentElement.getAttribute('data-theme') as 'light' | 'dark') || 'dark'
  );

  const toggle = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    smoothSwitch(next);
  }, [theme]);

  return (
    <button
      type="button"
      onClick={toggle}
      className={`glass pressable rounded-full w-8 h-8 md:w-9 md:h-9 flex items-center justify-center shrink-0 hover:bg-[var(--surface-hover,rgba(0,180,216,0.10))] ${className}`}
      title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {theme === 'dark' ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-mid)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-mid)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
        </svg>
      )}
    </button>
  );
}
