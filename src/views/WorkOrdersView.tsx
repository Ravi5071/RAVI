import React, { useEffect, useState } from 'react';
import { Plus, Sparkles, History, ArrowRight, AlertTriangle } from 'lucide-react';
import { api, formatDateTime } from '../api';
import type { Asset, User, WorkOrder } from '../types';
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

export function WorkOrdersView({ orgKey, user }: { orgKey: number; user: User }) {
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Corrective',
    priority: 'medium',
    asset_id: '',
    assigned_to: '',
  });
  const [aiHint, setAiHint] = useState<any | null>(null);

  const [activeWo, setActiveWo] = useState<WorkOrder | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [updateForm, setUpdateForm] = useState({
    status: '',
    root_cause: '',
    corrective_action: '',
    materials_used: '',
    completion_remarks: '',
    assigned_to: '',
  });

  const isManager = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor'].includes(user.role);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [wo, a] = await Promise.all([
        api.get<WorkOrder[]>(`/api/service-requests${statusFilter ? `?status=${statusFilter}` : ''}`),
        api.get<Asset[]>('/api/assets'),
      ]);
      setOrders(wo);
      setAssets(a);
      if (isManager) {
        const u = await api.get<User[]>('/api/users').catch(() => []);
        setUsers(u);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load work orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey, statusFilter]);

  const handleAiSuggest = async () => {
    if (!form.title && !form.description) return;
    try {
      const res = await api.post('/api/ai/wo-suggest', { title: form.title, description: form.description });
      setAiHint(res.suggestion);
      if (res.suggestion) {
        setForm((p) => ({
          ...p,
          category: res.suggestion.category || p.category,
          priority: res.suggestion.priority || p.priority,
        }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'AI triage failed');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/api/service-requests', {
        ...form,
        asset_id: form.asset_id ? Number(form.asset_id) : null,
        assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      });
      setShowCreate(false);
      setAiHint(null);
      setForm({ title: '', description: '', category: 'Corrective', priority: 'medium', asset_id: '', assigned_to: '' });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create work order');
    }
  };

  const openWo = async (wo: WorkOrder) => {
    setActiveWo(wo);
    setUpdateForm({
      status: wo.status,
      root_cause: wo.root_cause || '',
      corrective_action: wo.corrective_action || '',
      materials_used: wo.materials_used || '',
      completion_remarks: wo.completion_remarks || '',
      assigned_to: wo.assigned_to ? String(wo.assigned_to) : '',
    });
    const hist = await api.get<any[]>(`/api/service-requests/${wo.id}/history`).catch(() => []);
    setHistory(hist);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWo) return;
    setError(null);
    try {
      await api.put(`/api/service-requests/${activeWo.id}`, {
        ...updateForm,
        assigned_to: updateForm.assigned_to ? Number(updateForm.assigned_to) : null,
      });
      setActiveWo(null);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update work order');
    }
  };

  return (
    <div>
      <PageHeader
        title="Work Orders & Service Requests"
        subtitle="End-to-end maintenance lifecycle with SLA tracking, AI triage, and audit timeline"
        actions={
          <button type="button" onClick={() => setShowCreate(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Raise Work Order
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="flex gap-1.5 flex-wrap mb-4">
        {['', 'open', 'assigned', 'in_progress', 'pending', 'completed', 'verified', 'closed'].map((s) => (
          <button
            key={s || 'all'}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition ${
              statusFilter === s
                ? 'bg-sky-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {s ? s.replace('_', ' ') : 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : orders.length === 0 ? (
        <Card><EmptyState title="No work orders found" description="Create a service request or adjust your status filter." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">WO #</th>
                  <th className="px-4 py-3">Issue / Asset</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((wo) => (
                  <tr key={wo.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {wo.wo_number || `#${wo.id}`}
                      {Number(wo.is_overdue) === 1 && (
                        <div className="flex items-center gap-1 text-[10px] text-rose-600 font-sans mt-0.5">
                          <AlertTriangle className="w-3 h-3" /> SLA Overdue
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{wo.title || wo.description}</div>
                      <div className="text-[11px] text-slate-500">{wo.asset_name || 'General Facility'} · {formatDateTime(wo.timestamp)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{wo.category}</td>
                    <td className="px-4 py-3"><StatusBadge value={wo.priority} /></td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{wo.assigned_to_name || 'Unassigned'}</td>
                    <td className="px-4 py-3"><StatusBadge value={wo.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => openWo(wo)} className="text-xs font-semibold text-sky-600 hover:underline inline-flex items-center gap-1">
                        Manage <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Raise WO Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Raise Service Request / Work Order">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <Label required>Title</Label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Chiller #1 abnormal vibration" />
          </div>
          <div>
            <Label required>Description</Label>
            <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} placeholder="Describe symptoms, location, safety risk…" />
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={handleAiSuggest} className={btnSecondary}>
              <Sparkles className="w-4 h-4 text-indigo-500" /> Smart AI Triage
            </button>
          </div>
          {aiHint && (
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 text-xs space-y-1">
              <div className="font-bold text-indigo-700 dark:text-indigo-300">Suggested: {aiHint.category} · {aiHint.priority}</div>
              <div><strong>Likely cause:</strong> {aiHint.possible_root_cause}</div>
              <div><strong>Checklist hint:</strong> {aiHint.checklist_hint}</div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                <option>Corrective</option><option>Breakdown</option><option>Preventive</option><option>HVAC</option><option>Electrical</option><option>Fire Safety</option><option>Plumbing</option><option>Housekeeping</option><option>MEP</option>
              </select>
            </div>
            <div>
              <Label>Priority</Label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={inputCls}>
                <option value="low">Low (72h SLA)</option><option value="medium">Medium (24h SLA)</option><option value="high">High (12h SLA)</option><option value="critical">Critical (4h SLA)</option>
              </select>
            </div>
            <div>
              <Label>Linked Asset</Label>
              <select value={form.asset_id} onChange={(e) => setForm({ ...form, asset_id: e.target.value })} className={inputCls}>
                <option value="">— General —</option>
                {assets.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.asset_code})</option>)}
              </select>
            </div>
            {isManager && (
              <div>
                <Label>Assign Technician</Label>
                <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className={inputCls}>
                  <option value="">— Unassigned —</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowCreate(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Submit Work Order</button>
          </div>
        </form>
      </Modal>

      {/* Update WO & Audit Timeline Modal */}
      <Modal open={!!activeWo} onClose={() => setActiveWo(null)} title={`Work Order ${activeWo?.wo_number || ''}`}>
        {activeWo && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
              <div className="font-bold text-slate-900 dark:text-white text-sm">{activeWo.title}</div>
              <p className="text-slate-600 dark:text-slate-300">{activeWo.description}</p>
              <div className="text-slate-500">Raised by {activeWo.raised_by} · SLA Due: {formatDateTime(activeWo.sla_due_at)}</div>
            </div>

            <form onSubmit={handleUpdate} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label>Transition Status</Label>
                  <select value={updateForm.status} onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })} className={inputCls}>
                    <option value="open">Open</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="on_hold">On Hold</option>
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                    {isManager && <option value="verified">Verified</option>}
                    {isManager && <option value="closed">Closed</option>}
                    {isManager && <option value="cancelled">Cancelled</option>}
                  </select>
                </div>
                {isManager && (
                  <div>
                    <Label>Assignee</Label>
                    <select value={updateForm.assigned_to} onChange={(e) => setUpdateForm({ ...updateForm, assigned_to: e.target.value })} className={inputCls}>
                      <option value="">Unassigned</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <Label>Root Cause</Label>
                <input value={updateForm.root_cause} onChange={(e) => setUpdateForm({ ...updateForm, root_cause: e.target.value })} className={inputCls} />
              </div>
              <div>
                <Label>Corrective Action</Label>
                <input value={updateForm.corrective_action} onChange={(e) => setUpdateForm({ ...updateForm, corrective_action: e.target.value })} className={inputCls} />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label>Materials / Spares Used</Label>
                  <input value={updateForm.materials_used} onChange={(e) => setUpdateForm({ ...updateForm, materials_used: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <Label>Remarks</Label>
                  <input value={updateForm.completion_remarks} onChange={(e) => setUpdateForm({ ...updateForm, completion_remarks: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setActiveWo(null)} className={btnSecondary}>Cancel</button>
                <button type="submit" className={btnPrimary}>Save Update</button>
              </div>
            </form>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
                <History className="w-4 h-4 text-sky-500" /> Status History
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {history.map((h) => (
                  <div key={h.id} className="text-[11px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                    <span>
                      <strong>{h.to_status}</strong> {h.from_status ? `(from ${h.from_status})` : ''} — {h.note} <em>by {h.actor_name}</em>
                    </span>
                    <span className="text-slate-400 shrink-0">{formatDateTime(h.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
