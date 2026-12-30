import React, { useState } from 'react';
import {
  LayoutDashboard,
  Boxes,
  GitBranch,
  Wrench,
  CalendarClock,
  ClipboardCheck,
  SlidersHorizontal,
  Gauge,
  BookOpen,
  Route,
  Leaf,
  Handshake,
  Package,
  ShieldAlert,
  FolderOpen,
  BarChart3,
  Sparkles,
  Settings,
  Smartphone,
  ChevronDown,
  ChevronRight,
  QrCode,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Building2,
} from 'lucide-react';
import type { NavTab, Organization, User } from '../types';
import { roleLabel } from '../api';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}

interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    items: [{ id: 'dashboard', label: 'Overview & Analytics', icon: LayoutDashboard }],
  },
  {
    key: 'assets',
    label: 'Asset Management',
    items: [
      { id: 'assets', label: 'Asset Registry', icon: Boxes },
      { id: 'asset-hierarchy', label: 'Asset Hierarchy', icon: GitBranch },
    ],
  },
  {
    key: 'maintenance',
    label: 'Maintenance',
    items: [
      { id: 'work-orders', label: 'Work Orders', icon: Wrench },
      { id: 'pm-plans', label: 'Preventive (PM)', icon: CalendarClock },
    ],
  },
  {
    key: 'checklists',
    label: 'Inspections & Checklists',
    items: [
      { id: 'checklists', label: 'Run Checklists', icon: ClipboardCheck },
      {
        id: 'checklist-config',
        label: 'Checklist Builder',
        icon: SlidersHorizontal,
        roles: ['super_admin', 'admin', 'facility_manager'],
      },
    ],
  },
  {
    key: 'operations',
    label: 'Facility Operations',
    items: [
      { id: 'meter-readings', label: 'Meter Readings', icon: Gauge },
      { id: 'logbooks', label: 'Logbooks', icon: BookOpen },
      { id: 'rounds', label: 'Rounds Management', icon: Route },
      { id: 'sustainability', label: 'Sustainability', icon: Leaf },
    ],
  },
  {
    key: 'commercial',
    label: 'Commercial',
    items: [
      { id: 'amc-vendors', label: 'AMC & Vendors', icon: Handshake },
      { id: 'inventory', label: 'Inventory & PR', icon: Package },
    ],
  },
  {
    key: 'safety',
    label: 'Safety & Compliance',
    items: [
      { id: 'safety', label: 'PTW, Incidents & Training', icon: ShieldAlert },
      { id: 'documents', label: 'Documents Library', icon: FolderOpen },
    ],
  },
  {
    key: 'insights',
    label: 'Reports & AI',
    items: [
      { id: 'reports', label: 'Reports Center', icon: BarChart3 },
      { id: 'ai-assistant', label: 'FM Nexus AI', icon: Sparkles },
    ],
  },
  {
    key: 'admin',
    label: 'Administration',
    items: [
      {
        id: 'admin',
        label: 'Tenants, Users & Audit',
        icon: Settings,
        roles: ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'auditor'],
      },
      { id: 'mobile-guide', label: 'Mobile & QR Guide', icon: Smartphone },
    ],
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  user,
  orgs,
  activeOrgId,
  onChangeOrg,
  darkMode,
  onToggleDark,
  onOpenScanner,
  onLogout,
}: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: User;
  orgs: Organization[];
  activeOrgId: number;
  onChangeOrg: (orgId: number) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onOpenScanner: () => void;
  onLogout: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const toggleGroup = (key: string) => setCollapsed((p) => ({ ...p, [key]: !p[key] }));

  const canSee = (item: NavItem) => {
    if (!item.roles) return true;
    if (user.role === 'super_admin') return true;
    return item.roles.includes(user.role);
  };

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  const navBody = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 w-64 select-none">
      {/* Brand */}
      <div className="px-4 py-4 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center font-black text-white shadow-lg shadow-sky-900/40">
            FM
          </div>
          <div>
            <div className="font-extrabold tracking-tight leading-none text-white">FM NEXUS</div>
            <div className="text-[10px] text-sky-400 font-semibold uppercase tracking-widest mt-0.5">
              Enterprise CMMS
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Super Admin Tenant Switcher */}
      {user.role === 'super_admin' && orgs.length > 0 ? (
        <div className="px-3 pt-3 pb-2 border-b border-slate-800">
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 px-1">
            <Building2 className="w-3 h-3 text-sky-400" /> Active Client Tenant
          </label>
          <select
            value={activeOrgId}
            onChange={(e) => onChangeOrg(Number(e.target.value))}
            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.code})
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center gap-2 text-xs text-slate-300">
          <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="truncate font-medium">{user.org_name || 'Organization'}</span>
        </div>
      )}

      {/* Quick QR Scan button */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onOpenScanner();
          }}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition"
        >
          <QrCode className="w-4 h-4" /> Scan Asset / Checklist QR
        </button>
      </div>

      {/* Collapsible Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(canSee);
          if (visibleItems.length === 0) return null;
          const isCollapsed = !!collapsed[group.key];
          return (
            <div key={group.key} className="mb-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                className="w-full flex items-center justify-between px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200"
              >
                <span>{group.label}</span>
                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {!isCollapsed && (
                <div className="space-y-0.5 mt-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                          active
                            ? 'bg-sky-600/20 text-sky-300 border border-sky-500/30'
                            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer User & Controls */}
      <div className="p-3 border-t border-slate-800 space-y-2">
        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-slate-800/60">
          <div className="w-8 h-8 rounded-full bg-indigo-500/30 text-indigo-200 flex items-center justify-center font-bold text-xs shrink-0">
            {user.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">{user.name}</div>
            <div className="text-[10px] text-sky-400 truncate">{roleLabel(user.role)}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleDark}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-sky-300" />}
            {darkMode ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-xs font-semibold text-rose-300 border border-rose-500/30"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block h-screen sticky top-0 shrink-0 no-print">{navBody}</aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-slate-900 text-white border-b border-slate-800 no-print">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="p-1.5 rounded-lg hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-extrabold tracking-tight text-sm">FM NEXUS</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onOpenScanner} aria-label="Scan QR" className="p-2 rounded-lg bg-sky-600 text-white">
            <QrCode className="w-4 h-4" />
          </button>
          <button type="button" onClick={onToggleDark} aria-label="Toggle theme" className="p-2 rounded-lg bg-slate-800">
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-300" />}
          </button>
          <button type="button" onClick={onLogout} aria-label="Logout" className="p-2 rounded-lg bg-rose-600/20 text-rose-300">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10">{navBody}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-around py-1.5 no-print">
        {(
          [
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'work-orders', label: 'WOs', icon: Wrench },
            { id: 'checklists', label: 'Check', icon: ClipboardCheck },
            { id: 'assets', label: 'Assets', icon: Boxes },
          ] as const
        ).map((it) => {
          const Icon = it.icon;
          const active = activeTab === it.id;
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => handleNav(it.id)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold ${
                active ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              {it.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onLogout}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold text-rose-500"
        >
          <LogOut className="w-5 h-5" />
          Exit
        </button>
      </nav>
    </>
  );
}
