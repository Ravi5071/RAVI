import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, User as UserIcon, Building2 } from 'lucide-react';
import {
  api,
  setAuthToken,
  setActiveOrgId as setApiOrgId,
  setUnauthorizedHandler,
  roleLabel,
} from './api';
import type { NavTab, Organization, User } from './types';
import { Sidebar } from './components/Sidebar';
import { QrScannerModal, type QrResolvedPayload } from './components/QrScannerModal';
import { ErrorBanner, inputCls, btnPrimary } from './components/ui';
import { DashboardView } from './views/DashboardView';
import { AssetsView } from './views/AssetsView';
import { WorkOrdersView } from './views/WorkOrdersView';
import { PreventiveMaintenanceView } from './views/PreventiveMaintenanceView';
import { ChecklistsView } from './views/ChecklistsView';
import { ChecklistConfigView } from './views/ChecklistConfigView';
import { OperationsView } from './views/OperationsView';
import { CommercialView } from './views/CommercialView';
import { SafetyView } from './views/SafetyView';
import { ReportsView } from './views/ReportsView';
import { AiAssistantView } from './views/AiAssistantView';
import { AdminView } from './views/AdminView';
import { MobileAppView } from './views/MobileAppView';

const DEMO_ACCOUNTS = [
  { username: 'sadmin', label: 'Super Admin', org: 'All Clients' },
  { username: 'admin', label: 'Facility Admin', org: 'Apex E001' },
  { username: 'super', label: 'Supervisor', org: 'Apex E001' },
  { username: 'tech', label: 'Technician', org: 'Apex E001' },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [darkMode, setDarkMode] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrAssetId, setQrAssetId] = useState<number | null>(null);
  const [qrTemplateId, setQrTemplateId] = useState<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setApiOrgId(null);
      setUser(null);
      setAuthError('Your session expired. Please sign in again.');
    });
  }, []);

  const fetchOrgs = async () => {
    try {
      const list = await api.get<Organization[]>('/api/organizations');
      setOrgs(list);
    } catch {
      // non-fatal
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await api.post<{ token: string; user: User }>('/api/login', { username, password });
      setAuthToken(res.token);
      setApiOrgId(res.user.org_id);
      setActiveOrgId(res.user.org_id);
      setUser(res.user);
      setActiveTab('dashboard');
      await fetchOrgs();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/api/logout');
    } catch {
      // clear locally even if request fails
    }
    setAuthToken(null);
    setApiOrgId(null);
    setUser(null);
    setOrgs([]);
    setPassword('');
    setActiveTab('dashboard');
  };

  const handleChangeOrg = (orgId: number) => {
    setActiveOrgId(orgId);
    setApiOrgId(orgId);
  };

  const handleQrResolved = (res: QrResolvedPayload) => {
    const id = Number(res.entity?.id);
    if (res.entity_type === 'asset' && id) {
      setQrAssetId(id);
      setActiveTab('assets');
    } else if (res.entity_type === 'checklist_template' && id) {
      setQrTemplateId(id);
      setActiveTab('checklists');
    } else if (res.entity_type === 'round') {
      setActiveTab('rounds');
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 text-white">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-3xl shadow-2xl border border-slate-200/20 overflow-hidden">
          <div className="p-7 pb-5 bg-gradient-to-r from-sky-600 to-indigo-600 text-white">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center font-black text-xl">
                FM
              </div>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight leading-none">FM NEXUS</h1>
                <p className="text-xs text-sky-100 font-medium mt-1">
                  Enterprise CMMS · CAFM · Multi-Client SaaS
                </p>
              </div>
            </div>
          </div>

          <div className="p-7 space-y-5">
            <ErrorBanner message={authError} onDismiss={() => setAuthError(null)} />

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Username</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username"
                    autoComplete="username"
                    className={`${inputCls} pl-9`}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className={`${inputCls} pl-9`}
                  />
                </div>
              </div>
              <button type="submit" disabled={authLoading} className={`${btnPrimary} w-full py-2.5`}>
                <ShieldCheck className="w-4 h-4" />
                {authLoading ? 'Signing in…' : 'Sign In to Workspace'}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> Quick-Fill Demo Accounts (password: <code className="font-mono">password</code>)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword('password');
                    }}
                    className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-500 hover:bg-sky-50 dark:hover:bg-sky-500/10 transition"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{acc.label}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {acc.username} · {acc.org}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        orgs={orgs}
        activeOrgId={activeOrgId}
        onChangeOrg={handleChangeOrg}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onOpenScanner={() => setScannerOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8">
        <div className="hidden lg:flex items-center justify-between mb-4 text-xs text-slate-500 dark:text-slate-400 no-print">
          <div>
            Active Role: <strong className="text-slate-800 dark:text-slate-200">{roleLabel(user.role)}</strong>
          </div>
          <div>
            Tenant:{' '}
            <strong className="text-sky-600 dark:text-sky-400">
              {orgs.find((o) => o.id === activeOrgId)?.name || user.org_name || 'Organization'}
            </strong>
          </div>
        </div>

        {activeTab === 'dashboard' && <DashboardView orgKey={activeOrgId} onNavigate={setActiveTab} />}
        {activeTab === 'assets' && (
          <AssetsView
            orgKey={activeOrgId}
            user={user}
            mode="registry"
            initialAssetId={qrAssetId}
            onClearInitialAsset={() => setQrAssetId(null)}
          />
        )}
        {activeTab === 'asset-hierarchy' && <AssetsView orgKey={activeOrgId} user={user} mode="hierarchy" />}
        {activeTab === 'work-orders' && <WorkOrdersView orgKey={activeOrgId} user={user} />}
        {activeTab === 'pm-plans' && <PreventiveMaintenanceView orgKey={activeOrgId} user={user} />}
        {activeTab === 'checklists' && (
          <ChecklistsView
            orgKey={activeOrgId}
            user={user}
            initialTemplateId={qrTemplateId}
            onClearInitialTemplate={() => setQrTemplateId(null)}
          />
        )}
        {activeTab === 'checklist-config' && <ChecklistConfigView orgKey={activeOrgId} />}
        {(activeTab === 'meter-readings' || activeTab === 'logbooks' || activeTab === 'rounds' || activeTab === 'sustainability') && (
          <OperationsView orgKey={activeOrgId} section={activeTab} />
        )}
        {(activeTab === 'amc-vendors' || activeTab === 'inventory') && (
          <CommercialView orgKey={activeOrgId} section={activeTab} />
        )}
        {(activeTab === 'safety' || activeTab === 'documents') && (
          <SafetyView orgKey={activeOrgId} user={user} mode={activeTab} />
        )}
        {activeTab === 'reports' && <ReportsView orgKey={activeOrgId} />}
        {activeTab === 'ai-assistant' && <AiAssistantView orgKey={activeOrgId} />}
        {activeTab === 'admin' && <AdminView orgKey={activeOrgId} user={user} onOrgsChanged={fetchOrgs} />}
        {activeTab === 'mobile-guide' && <MobileAppView />}
      </main>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onResolved={handleQrResolved}
      />
    </div>
  );
}
