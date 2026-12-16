import React from 'react';
import type { AppView } from './Header';

interface FooterProps {
  onNavigate: (view: AppView) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const links: Array<{ id: AppView; label: string }> = [
    { id: 'how-it-works', label: 'How it works' },
    { id: 'about', label: 'About' },
    { id: 'contact', label: 'Contact' },
    { id: 'privacy', label: 'Privacy' },
    { id: 'disclosure', label: 'Disclosure' },
  ];

  return (
    <footer className="mt-16 border-t-2 border-[var(--line)] bg-[var(--surface)]/90">
      <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 py-6 text-sm">
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          {links.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.id)}
              className="font-semibold text-[var(--muted)] hover:text-[var(--brand)] cursor-pointer"
            >
              {link.label}
            </button>
          ))}
        </div>
        <p className="text-xs font-semibold text-[var(--muted)] text-center sm:text-right">
          Points only. Nothing to buy, bet or win.
        </p>
      </div>
    </footer>
  );
};
