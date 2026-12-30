import React, { useEffect, useState } from 'react';
import {
  Boxes,
  Wrench,
  ClipboardCheck,
  CalendarClock,
  ShieldAlert,
  Package,
  FileWarning,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { api, formatDateTime } from '../api';
import type { DashboardStats, NavTab } from '../types';
import { Card, KpiCard, PageHeader, StatusBadge, LoadingState, ErrorBanner, btnSecondary } from '../components/ui';

const COLORS = ['#0284c7', '#10b981', '#f59e0b', '#ef4444', '#6366f1', '#14b8a6', '#64748b'];

export function DashboardView({
  orgKey,
  onNavigate,
}: {
  orgKey: number;
  onNavigate: (tab: NavTab) => void;
}) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<DashboardStats>('/api/dashboard/stats');
      setStats(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard stats');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey]);

  if (loading) return <LoadingState label="Loading live facility telemetry…" />;

  const k = stats?.kpis;

  return (
    <div>
      <PageHeader
        title="Executive Command Center"
        subtitle="Live multi-site CMMS, maintenance, compliance, and sustainability overview"
        actions={
          <button type="button" onClick={load} className={btnSecondary}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {k && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
            <KpiCard
              label="Total Assets"
              value={k.totalAssets}
              sub={`${k.operationalAssets} operational`}
              icon={Boxes}
              tone="sky"
            />
            <KpiCard
              label="Open Work Orders"
              value={k.openRequests}
              sub={`${k.overdueWorkOrders} SLA overdue`}
              icon={Wrench}
              tone={k.overdueWorkOrders > 0 ? 'rose' : 'amber'}
            />
            <KpiCard
              label="Checklist Compliance"
              value={`${k.complianceRate}%`}
              sub={`${k.completedChecklists} submitted · ${k.checklistExceptions} exceptions`}
              icon={ClipboardCheck}
              tone="emerald"
            />
            <KpiCard
              label="PM Compliance"
              value={`${k.pmCompletionRate}%`}
              sub={`${k.activePmPlans} active · ${k.overduePm} overdue`}
              icon={CalendarClock}
              tone={k.overduePm > 0 ? 'rose' : 'indigo'}
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <KpiCard label="Expiring AMCs (45d)" value={k.expiringAmc} icon={FileWarning} tone="amber" />
            <KpiCard label="Low Stock Parts" value={k.lowStockCount} icon={Package} tone={k.lowStockCount > 0 ? 'rose' : 'emerald'} />
            <KpiCard label="Active Permits (PTW)" value={k.activePermits} icon={ShieldAlert} tone="sky" />
            <KpiCard label="Open Incidents" value={k.openIncidents} icon={AlertTriangle} tone={k.openIncidents > 0 ? 'rose' : 'emerald'} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
            <Card className="p-4 xl:col-span-2">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Work Orders by Status</h2>
                <button type="button" onClick={() => onNavigate('work-orders')} className="text-xs text-sky-600 dark:text-sky-400 font-semibold flex items-center gap-1 hover:underline">
                  View all <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.charts.woByStatus || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0284c7" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Assets by Category</h2>
                <button type="button" onClick={() => onNavigate('assets')} className="text-xs text-sky-600 dark:text-sky-400 font-semibold flex items-center gap-1 hover:underline">
                  Registry <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats?.charts.assetByCategory || []}
                      dataKey="count"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {(stats?.charts.assetByCategory || []).map((_entry, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-6">
            <Card className="p-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Energy & Solar Trend (kWh)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats?.charts.sustainabilityTrend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="record_date" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="energy_kwh" stroke="#0284c7" fill="#0284c7" fillOpacity={0.18} name="Grid kWh" />
                    <Area type="monotone" dataKey="solar_kwh" stroke="#10b981" fill="#10b981" fillOpacity={0.2} name="Solar kWh" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Site Performance</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2 pr-3">Site</th>
                      <th className="py-2 px-2">Code</th>
                      <th className="py-2 px-2 text-right">Assets</th>
                      <th className="py-2 px-2 text-right">Open WOs</th>
                      <th className="py-2 pl-2 text-right">Checklists</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stats?.sitePerformance || []).map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">{s.name}</td>
                        <td className="py-2.5 px-2 font-mono text-slate-500">{s.code}</td>
                        <td className="py-2.5 px-2 text-right">{s.assets}</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-amber-600">{s.open_wo}</td>
                        <td className="py-2.5 pl-2 text-right text-emerald-600">{s.checklists}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Upcoming PM Schedule</h2>
                <button type="button" onClick={() => onNavigate('pm-plans')} className="text-xs text-sky-600 dark:text-sky-400 font-semibold hover:underline">
                  Manage PM
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(stats?.upcomingPm || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No active PM plans scheduled.</p>
                ) : (
                  stats?.upcomingPm.map((pm) => (
                    <div key={pm.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{pm.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {pm.asset_name || 'General'} · {pm.frequency}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">{pm.next_due_date}</span>
                        <StatusBadge value={pm.priority} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="w-4 h-4 text-sky-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Audit Activity</h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                {(stats?.recentActivity || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No activity recorded yet.</p>
                ) : (
                  stats?.recentActivity.map((act) => (
                    <div key={act.id} className="py-2 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {act.action.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {act.username} · {act.entity_type} {act.entity_id ? `#${act.entity_id}` : ''}
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatDateTime(act.timestamp)}</span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
