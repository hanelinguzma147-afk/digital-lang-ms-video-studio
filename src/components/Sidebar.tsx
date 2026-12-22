import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  Film,
  FolderKanban,
  FolderOpen,
  Home,
  Image as ImageIcon,
  LayoutTemplate,
  LogOut,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ArrowLeftRight,
  PlusSquare,
  Settings,
  Shapes,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { StudioSection } from '../types/studio';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeSection: StudioSection;
  onSelectSection: (section: StudioSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  side?: 'left' | 'right';
  onToggleSide?: () => void;
  user: User | null;
  onOpenWorkspace: () => void;
  onGoogleSignIn: () => void;
  onGoogleLogout: () => void;
}

interface NavItem {
  id: StudioSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Estudio',
    items: [
      { id: 'home', label: 'Inicio', icon: Home },
      { id: 'new-project', label: 'Nuevo proyecto', icon: PlusSquare },
      { id: 'projects', label: 'Mis proyectos', icon: FolderKanban },
    ],
  },
  {
    title: 'Recursos',
    items: [
      { id: 'library', label: 'Biblioteca multimedia', icon: FolderOpen },
      { id: 'video', label: 'Vídeo', icon: Film },
      { id: 'audio', label: 'Audio', icon: Music },
      { id: 'images', label: 'Imágenes', icon: ImageIcon },
      { id: 'text', label: 'Texto y títulos', icon: Type },
      { id: 'elements', label: 'Elementos', icon: Shapes },
      { id: 'templates', label: 'Plantillas', icon: LayoutTemplate },
    ],
  },
  {
    title: 'Avanzado',
    items: [
      { id: 'ai', label: 'Herramientas IA', icon: Sparkles },
      { id: 'settings', label: 'Configuración', icon: Settings },
    ],
  },
];

const SIDEBAR_PREFS_KEY = 'dlms_sidebar_prefs_v1';
const HOME_ONLY_ITEMS = new Set<StudioSection>(['new-project', 'projects', 'settings']);

function loadSidebarPrefs(): { collapsed: boolean; closedGroups: string[]; width: number } {
  try {
    const raw = localStorage.getItem(SIDEBAR_PREFS_KEY);
    if (!raw) return { collapsed: false, closedGroups: [], width: 240 };
    const parsed = JSON.parse(raw) as { collapsed?: boolean; closedGroups?: string[]; width?: number };
    const w = Number(parsed.width);
    return {
      collapsed: Boolean(parsed.collapsed),
      closedGroups: Array.isArray(parsed.closedGroups) ? parsed.closedGroups : [],
      width: w >= 184 && w <= 360 ? w : 240,
    };
  } catch {
    return { collapsed: false, closedGroups: [], width: 240 };
  }
}

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  side = 'left',
  onToggleSide,
  user,
  onOpenWorkspace,
  onGoogleSignIn,
  onGoogleLogout,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => loadSidebarPrefs().collapsed);
  const [closedGroups, setClosedGroups] = useState<string[]>(() => loadSidebarPrefs().closedGroups);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => loadSidebarPrefs().width);
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        SIDEBAR_PREFS_KEY,
        JSON.stringify({ collapsed, closedGroups, width: sidebarWidth })
      );
    } catch {
      // ignore storage errors
    }
  }, [collapsed, closedGroups, sidebarWidth]);

  const startResizeSidebar = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    setIsResizing(true);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const delta = side === 'left' ? ev.clientX - startX : startX - ev.clientX;
      const next = Math.max(184, Math.min(360, startW + delta));
      setSidebarWidth(next);
    };
    const onUp = () => {
      setIsResizing(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const toggleGroup = (title: string) => {
    setClosedGroups((prev) =>
      prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title]
    );
  };

  const handleSelect = (id: StudioSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const renderAside = (isMobileDrawer: boolean) => {
    const isRail = !isMobileDrawer && collapsed;
    const CollapseIcon =
      side === 'right'
        ? isRail
          ? PanelRightOpen
          : PanelRightClose
        : isRail
          ? PanelLeftOpen
          : PanelLeftClose;

    return (
      <aside
        style={isRail || isMobileDrawer ? undefined : { width: `${sidebarWidth}px` }}
        className={`relative flex h-full shrink-0 flex-col bg-[#0c0f15] select-none ${
          isResizing ? '' : 'transition-[width] duration-200 ease-out'
        } ${isRail ? 'w-16' : isMobileDrawer ? 'w-64 border-r border-[#1e2533]' : ''}`}
      >
        <div
          className={`flex h-14 items-center border-b border-[#1a202d] ${
            isRail ? 'justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          {!isRail && (
            <button
              type="button"
              onClick={() => handleSelect('home')}
              className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf] rounded-lg min-w-0"
            >
              <BrandLogo />
            </button>
          )}
          <div className="flex items-center gap-0.5 shrink-0">
            {!isMobileDrawer && !isRail && onToggleSide && (
              <button
                type="button"
                onClick={onToggleSide}
                title={
                  side === 'left'
                    ? 'Mover menú lateral a la derecha'
                    : 'Mover menú lateral a la izquierda'
                }
                aria-label="Cambiar lado del menú lateral"
                className="rounded-lg p-1.5 text-[#6c788e] hover:bg-[#181f2c] hover:text-[#38bdf8] transition-colors"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
            )}
            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Cerrar menú"
                className="rounded-lg p-1.5 text-[#8b96a9] hover:bg-[#181f2c] hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                title={isRail ? 'Expandir menú lateral' : 'Contraer menú lateral'}
                aria-label={isRail ? 'Expandir menú lateral' : 'Contraer menú lateral'}
                className="rounded-lg p-1.5 text-[#8b96a9] hover:bg-[#181f2c] hover:text-[#2dd4bf] transition-colors"
              >
                <CollapseIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <nav
          className={`flex-1 overflow-y-auto py-3 ${isRail ? 'px-2 space-y-3' : 'px-3 space-y-4'}`}
          aria-label="Menú principal"
        >
          {NAV_GROUPS.map((group, gIdx) => {
            const isHome = activeSection === 'home';
            const allowedItems = isHome
              ? group.items
              : group.items.filter((item) => !HOME_ONLY_ITEMS.has(item.id));
            if (allowedItems.length === 0) return null;
            const isGroupClosed = !isRail && closedGroups.includes(group.title);
            const visibleItems = isGroupClosed
              ? allowedItems.filter((item) => item.id === activeSection)
              : allowedItems;

            return (
              <div
                key={group.title}
                className={isRail && gIdx > 0 ? 'border-t border-[#181f2c] pt-3' : ''}
              >
                {!isRail && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    className="flex w-full items-center justify-between px-2.5 py-1 mb-1 rounded-md text-[10px] font-semibold uppercase tracking-[0.14em] text-[#647188] hover:text-[#cbd5e1] hover:bg-[#121721] transition-colors"
                  >
                    <span>{group.title}</span>
                    {isGroupClosed ? (
                      <ChevronRight className="h-3 w-3 opacity-70" />
                    ) : (
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    )}
                  </button>
                )}

                <ul className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          title={isRail ? item.label : undefined}
                          aria-label={item.label}
                          className={`group flex w-full items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                            isRail ? 'justify-center p-2.5' : 'gap-2.5 px-2.5 py-2'
                          } ${
                            active
                              ? 'bg-[#17212e] text-[#edf1f7]'
                              : 'text-[#929db0] hover:bg-[#141a24] hover:text-[#e2e8f0]'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              active
                                ? 'text-[#2dd4bf]'
                                : 'text-[#6c788e] group-hover:text-[#cbd5e1]'
                            }`}
                          />
                          {!isRail && <span className="truncate">{item.label}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {activeSection === 'home' && (
          <div className={`border-t border-[#1a202d] space-y-2 ${isRail ? 'p-2' : 'p-3'}`}>
            <button
              type="button"
              onClick={() => {
                onOpenWorkspace();
                onCloseMobile();
              }}
              title={isRail ? 'Google Workspace' : undefined}
              aria-label="Google Workspace"
              className={`flex w-full items-center rounded-lg border border-[#232c3d] bg-[#111620] text-left text-xs font-medium text-[#cbd5e1] hover:border-[#38bdf8]/50 hover:text-white transition-colors ${
                isRail ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
              }`}
            >
              <Cloud className="h-4 w-4 shrink-0 text-[#38bdf8]" />
              {!isRail && <span className="truncate">Google Workspace</span>}
            </button>

            {user ? (
              isRail ? (
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  title={`Cerrar sesión (${user.email})`}
                  aria-label="Cerrar sesión de Google"
                  className="flex w-full items-center justify-center rounded-lg p-1.5 hover:bg-[#1a2230] transition-colors"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Cuenta Google'}
                      className="h-7 w-7 rounded-full object-cover border border-[#2a3447]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e293b] text-xs font-semibold text-[#2dd4bf]">
                      {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Cuenta Google'}
                      className="h-7 w-7 rounded-full object-cover border border-[#2a3447] shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1e293b] text-xs font-semibold text-[#2dd4bf]">
                      {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[#e2e8f0]">
                      {user.displayName || 'Usuario'}
                    </p>
                    <p className="truncate text-[10px] text-[#758298]">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={onGoogleLogout}
                    title="Cerrar sesión de Google"
                    aria-label="Cerrar sesión de Google"
                    className="rounded-md p-1.5 text-[#758298] hover:bg-[#1a2230] hover:text-red-400 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            ) : (
              !isRail && (
                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  className="w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-[#8b96a9] hover:bg-[#141a24] hover:text-[#edf1f7] transition-colors"
                >
                  Conectar Drive, Gmail, Sheets y Chat
                </button>
              )
            )}
          </div>
        )}
      </aside>
    );
  };

  const desktopDivider = (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Redimensionar menú lateral"
      onPointerDown={collapsed ? undefined : startResizeSidebar}
      onDoubleClick={() => {
        if (collapsed) setCollapsed(false);
        else setSidebarWidth(240);
      }}
      title={
        collapsed
          ? 'Doble clic para expandir el menú lateral'
          : 'Arrastra para ajustar el ancho · Doble clic para restablecer'
      }
      className={`group hidden lg:flex w-1.5 shrink-0 items-center justify-center bg-[#090c11] border-[#1c2330] transition-colors select-none touch-none ${
        side === 'left' ? 'border-r' : 'border-l'
      } ${
        collapsed
          ? 'cursor-pointer hover:bg-[#16202e]'
          : isResizing
            ? 'cursor-col-resize bg-[#2dd4bf]/20'
            : 'cursor-col-resize hover:bg-[#2dd4bf]/15'
      }`}
    >
      <div
        className={`w-[3px] rounded-full transition-all duration-150 ${
          collapsed
            ? 'h-6 bg-[#243044] group-hover:h-10 group-hover:bg-[#38bdf8]/70'
            : isResizing
              ? 'h-16 bg-[#2dd4bf]'
              : 'h-8 bg-[#253044] group-hover:h-14 group-hover:bg-[#2dd4bf]'
        }`}
      />
    </div>
  );

  return (
    <>
      <div className="hidden lg:flex h-full shrink-0">
        {side === 'right' && desktopDivider}
        {renderAside(false)}
        {side === 'left' && desktopDivider}
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderAside(true)}</div>
        </div>
      )}
    </>
  );
}
