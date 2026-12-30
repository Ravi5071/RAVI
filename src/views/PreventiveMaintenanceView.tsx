import React, { useEffect, useState } from 'react';
import { Plus, PlayCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import type { Asset, ChecklistTemplate, PmPlan, User } from '../types';
import {
  Card,
  PageHeader,
  StatusBadge,
  Modal,
  ErrorBanner,
  LoadingState,
  EmptyState,
  Label,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui';

export function PreventiveMaintenanceView({ orgKey, user }: { orgKey: number; user: User }) {
  const [plans, setPlans] = useState<PmPlan[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    title: '',
    frequency: 'Monthly',
    next_due_date: new Date().toISOString().slice(0, 10),
    asset_id: '',
    template_id: '',
    priority: 'medium',
    notes: '',
  });

  const canManage = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'engineer'].includes(user.role);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, a, t] = await Promise.all([
        api.get<PmPlan[]>('/api/pm-plans'),
        api.get<Asset[]>('/api/assets'),
        api.get<ChecklistTemplate[]>('/api/checklist-templates'),
      ]);
      setPlans(p);
      setAssets(a);
      setTemplates(t);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load PM plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/api/pm-plans', {
        ...form,
        asset_id: form.asset_id ? Number(form.asset_id) : null,
        template_id: form.template_id ? Number(form.template_id) : null,
      });
      setShowAdd(false);
      setForm({ title: '', frequency: 'Monthly', next_due_date: new Date().toISOString().slice(0, 10), asset_id: '', template_id: '', priority: 'medium', notes: '' });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create PM plan');
    }
  };

  const generateWo = async (pm: PmPlan) => {
    setError(null);
    setToast(null);
    try {
      const res = await api.post<{ wo_number: string }>(`/api/pm-plans/${pm.id}/generate-wo`);
      setToast(`Generated Work Order ${res.wo_number} for "${pm.title}".`);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not generate WO');
    }
  };

  return (
    <div>
      <PageHeader
        title="Preventive Maintenance (PM)"
        subtitle="Scheduled maintenance cycles with idempotent work order generation"
        actions={
          canManage && (
            <button type="button" onClick={() => setShowAdd(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> New PM Plan
            </button>
          )
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {toast && (
        <div className="mb-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : plans.length === 0 ? (
        <Card><EmptyState title="No PM plans configured" /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map((pm) => {
            const isOverdue = new Date(pm.next_due_date).getTime() < Date.now() - 86400000;
            const generatedForCycle = pm.last_generated_for_date === pm.next_due_date;
            return (
              <Card key={pm.id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">{pm.title}</h3>
                    <StatusBadge value={isOverdue ? 'overdue' : pm.priority} />
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <div>Asset: <span className="font-semibold text-slate-700 dark:text-slate-200">{pm.asset_name || 'General'}</span></div>
                    <div>Frequency: <span className="font-semibold">{pm.frequency}</span></div>
                    <div>Next Due: <span className={`font-mono font-bold ${isOverdue ? 'text-rose-600' : 'text-slate-800 dark:text-slate-100'}`}>{pm.next_due_date}</span></div>
                    {pm.template_name && <div>Checklist: {pm.template_name}</div>}
                    {pm.last_completed_date && <div>Last Completed: {pm.last_completed_date}</div>}
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    {generatedForCycle ? 'WO generated for cycle' : 'Ready to trigger'}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      disabled={generatedForCycle}
                      onClick={() => generateWo(pm)}
                      className={btnSecondary}
                    >
                      <PlayCircle className="w-4 h-4 text-sky-600" /> Generate WO
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Create Preventive Maintenance Plan">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <Label required>PM Plan Title</Label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Monthly DG Load Bank Test" />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Frequency</Label>
              <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className={inputCls}>
                <option>Daily</option><option>Weekly</option><option>Bi-Weekly</option><option>Monthly</option><option>Quarterly</option><option>Semi-Annual</option><option>Annual</option>
              </select>
            </div>
            <div>
              <Label required>Next Due Date</Label>
              <input required type="date" value={form.next_due_date} onChange={(e) => setForm({ ...form, next_due_date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <Label>Asset</Label>
              <select value={form.asset_id} onChange={(e) => setForm({ ...form, asset_id: e.target.value })} className={inputCls}>
                <option value="">— Select Asset —</option>
                {assets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Checklist Template</Label>
              <select value={form.template_id} onChange={(e) => setForm({ ...form, template_id: e.target.value })} className={inputCls}>
                <option value="">— Optional —</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Priority</Label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={inputCls}>
                <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <Label>Instructions / Notes</Label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save PM Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
