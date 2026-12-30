import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CloseIcon, CollapseRailIcon, MenuIcon, PortalNavIcon, SearchIcon } from './Icons';

export interface PortalNavItem {
  id: string;
  label: string;
  href: string;
}

export interface PortalNavGroup {
  id: string;
  title: string;
  items: readonly PortalNavItem[];
}

export interface PortalShellProps {
  portalName: string;
  navGroups: readonly PortalNavGroup[];
  activeItemId: string;
  onNavigate: (item: PortalNavItem) => void;
  communityLabel: string;
  roleScopeLabel: string;
  userMenu: ReactNode;
  children: ReactNode;
}

export function PortalShell({
  portalName,
  navGroups,
  activeItemId,
  onNavigate,
  communityLabel,
  roleScopeLabel,
  userMenu,
  children,
}: PortalShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const query = filterText.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!query) return navGroups;
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(query)),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, query]);

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && collapsed;
    return (
      <>
        <div
          className={`flex h-14 items-center border-b border-white/10 ${
            compact ? 'justify-center px-2' : 'justify-between gap-2 px-4'
          }`}
        >
          {!compact ? (
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[var(--primary)] text-[13px] font-bold text-white">
                M
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] font-semibold leading-tight text-on-sidebar">Mana</span>
                <span className="truncate text-[11px] font-medium text-sidebar-muted">Healthcare Portal</span>
              </div>
            </div>
          ) : null}

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="rounded p-1.5 text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <CloseIcon size={18} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded p-1.5 text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <CollapseRailIcon size={16} collapsed={collapsed} />
            </button>
          )}
        </div>

        {!compact ? (
          <div className="px-3 pt-3 pb-1.5">
            <label htmlFor={isMobileDrawer ? 'mobile-nav-filter' : 'sidebar-nav-filter'} className="sr-only">
              Filter navigation
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sidebar-muted">
                <SearchIcon size={15} />
              </span>
              <input
                id={isMobileDrawer ? 'mobile-nav-filter' : 'sidebar-nav-filter'}
                type="search"
                value={filterText}
                onChange={(event) => setFilterText(event.target.value)}
                placeholder="Filter navigation..."
                className="w-full rounded border border-white/15 bg-white/10 py-1.5 pl-8 pr-7 text-[12px] text-on-sidebar placeholder:text-sidebar-muted/85 focus:border-white/30 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              />
              {filterText ? (
                <button
                  type="button"
                  onClick={() => setFilterText('')}
                  aria-label="Clear menu filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-sidebar-muted hover:text-white"
                >
                  <CloseIcon size={13} />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <nav aria-label={`${portalName} navigation`} className="hide-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto px-2.5 py-2.5">
          {visibleGroups.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12px] text-sidebar-muted">
              <p>No matches for &ldquo;{filterText}&rdquo;</p>
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="mt-2 font-semibold text-white underline"
              >
                Clear filter
              </button>
            </div>
          ) : (
            visibleGroups.map((group, groupIdx) => (
              <div
                key={group.id}
                className={`flex flex-col gap-1 ${groupIdx > 0 ? 'border-t border-white/10 pt-3' : ''}`}
              >
                {!compact ? (
                  <span className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
                    {group.title}
                  </span>
                ) : null}
                <ul className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const active = item.id === activeItemId;
                    return (
                      <li key={item.id}>
                        <a
                          href={item.href}
                          title={compact ? item.label : undefined}
                          aria-label={compact ? item.label : undefined}
                          aria-current={active ? 'page' : undefined}
                          onClick={(event) => {
                            if (
                              event.button !== 0 ||
                              event.ctrlKey ||
                              event.metaKey ||
                              event.shiftKey ||
                              event.altKey
                            ) {
                              return;
                            }
                            event.preventDefault();
                            onNavigate(item);
                            setMobileOpen(false);
                          }}
                          className={`flex min-h-8 items-center rounded text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                            compact ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5'
                          } ${
                            active
                              ? 'bg-success-container font-semibold text-on-success-container'
                              : 'text-on-sidebar/90 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <PortalNavIcon
                            itemId={item.id}
                            className={active ? 'text-[var(--mana-success)]' : 'text-sidebar-muted'}
                          />
                          {!compact ? <span className="min-w-0 flex-1 truncate">{item.label}</span> : null}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </nav>

        {!compact ? (
          <div className="border-t border-white/10 p-3">
            <div className="flex flex-col gap-0.5 rounded bg-white/10 px-3 py-2">
              <span className="text-[11px] font-semibold text-sidebar-muted">Active role scope</span>
              <span className="text-[12px] font-medium text-on-sidebar">{roleScopeLabel}</span>
            </div>
          </div>
        ) : null}
      </>
    );
  };

  return (
    <div className="flex min-h-screen bg-background text-on-background">
      <aside
        className={`hidden shrink-0 border-r border-white/10 bg-gradient-to-b from-sidebar-start via-sidebar-mid to-sidebar-end text-on-sidebar transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-[220px]'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Portal navigation menu">
          <div className="absolute inset-0 bg-[#131B2E]/55" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-[240px] max-w-[85vw] flex-col border-r border-white/10 bg-gradient-to-b from-sidebar-start via-sidebar-mid to-sidebar-end text-on-sidebar shadow-xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-12 items-center justify-between gap-4 border-b border-outline-variant bg-surface px-3 lg:h-14 lg:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-outline-variant text-on-surface hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] lg:hidden"
            >
              <MenuIcon size={18} />
            </button>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-on-surface-variant">Community:</span>
              <span className="truncate text-[13px] font-semibold text-on-surface">{communityLabel}</span>
              <span className="hidden items-center gap-1.5 rounded-full bg-success-container px-2.5 py-0.5 text-[11px] font-semibold text-on-success-container sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--mana-success)]" aria-hidden="true" />
                Healthcare workspace
              </span>
            </div>
          </div>
          <div className="shrink-0">{userMenu}</div>
        </header>

        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3 pt-3 pb-16 lg:px-4 lg:pt-4 lg:pb-6">
          {children}
        </main>
      </div>
    </div>
  );
}
