import { useEffect, useRef, useState } from 'preact/hooks';
import type { AuthSession } from '../../adapters/authClient.js';
import { formatBytes } from '../../core/format.js';
import { Logo } from '../../ui/Logo.js';

interface NavbarProps {
  session: AuthSession;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleSidebar: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  storageUsed: number | null;
  onClearOffline: () => void;
  onLogout: () => void;
}

export function Navbar({
  session,
  searchQuery,
  onSearchChange,
  onToggleSidebar,
  theme,
  onToggleTheme,
  storageUsed,
  onClearOffline,
  onLogout,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [menuOpen]);

  const initial = (session.familyName || session.email || 'M')
    .charAt(0)
    .toUpperCase();

  return (
    <header class="navbar">
      <div class="navLeft">
        <button
          type="button"
          class="btn btnIcon menuToggle"
          onClick={onToggleSidebar}
          aria-label="Toggle menu"
        >
          ☰
        </button>
        <Logo size={26} />
      </div>

      <div class="navSearch">
        <input
          type="search"
          class="searchInput"
          placeholder="Search album or year…"
          aria-label="Search album or year"
          value={searchQuery}
          onInput={(e) => onSearchChange((e.target as HTMLInputElement).value)}
        />
      </div>

      <div class="navRight" ref={menuRef}>
        <button
          type="button"
          class="avatarBtn"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-label="Profile menu"
          title={session.familyName || session.email}
        >
          {initial}
        </button>

        {menuOpen && (
          <div class="profileMenu" role="menu">
            <div class="profileHead">
              <strong>{session.familyName || 'Family Member'}</strong>
              <span class="metaText">{session.email}</span>
            </div>
            <button
              type="button"
              class="menuItem"
              onClick={onToggleTheme}
              role="menuitem"
            >
              <span>Theme</span>
              <span class="metaText">
                {theme === 'light' ? 'Light' : 'Dark'}
              </span>
            </button>
            <button
              type="button"
              class="menuItem"
              onClick={() => {
                onClearOffline();
                setMenuOpen(false);
              }}
              role="menuitem"
            >
              <span>Clear offline</span>
              <span class="metaText">
                {storageUsed !== null ? formatBytes(storageUsed) : '0 B'}
              </span>
            </button>
            <button
              type="button"
              class="menuItem menuDanger"
              onClick={onLogout}
              role="menuitem"
            >
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
