import React, { useEffect, useState } from 'react';
import { Plus, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import { api, formatDate, formatDateTime, safeOpenUrl } from '../api';
import type { DocumentItem, User } from '../types';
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

export function SafetyView({
  orgKey,
  user,
  mode,
}: {
  orgKey: number;
  user: User;
  mode: 'safety' | 'documents';
}) {
  const [subTab, setSubTab] = useState<'permits' | 'incidents' | 'training'>('permits');
  const [permits, setPermits] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [training, setTraining] = useState<any[]>([]);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [ptwForm, setPtwForm] = useState({ permit_type: 'Hot Work', location: '', risk_level: 'high', description: '', valid_to: '' });
  const [incForm, setIncForm] = useState({ title: '', category: 'Safety', severity: 'medium', location: '', description: '', immediate_action: '' });
  const [trnForm, setTrnForm] = useState({ employee_name: '', topic: '', trainer: '', training_date: new Date().toISOString().slice(0, 10), expiry_date: '', score: '90' });
  const [docForm, setDocForm] = useState({ title: '', type: 'SOP', url: '', version: '1.0', expiry_date: '', description: '' });

  const canApprove = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'safety_officer'].includes(user.role);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'documents') {
        setDocs(await api.get<DocumentItem[]>('/api/documents'));
      } else {
        const [p, i, t] = await Promise.all([
          api.get<any[]>('/api/permits'),
          api.get<any[]>('/api/incidents'),
          api.get<any[]>('/api/training'),
        ]);
        setPermits(p);
        setIncidents(i);
        setTraining(t);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load safety/document records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey, mode]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (mode === 'documents') {
        await api.post('/api/documents', docForm);
        setDocForm({ title: '', type: 'SOP', url: '', version: '1.0', expiry_date: '', description: '' });
      } else if (subTab === 'permits') {
        await api.post('/api/permits', ptwForm);
        setPtwForm({ permit_type: 'Hot Work', location: '', risk_level: 'high', description: '', valid_to: '' });
      } else if (subTab === 'incidents') {
        await api.post('/api/incidents', incForm);
        setIncForm({ title: '', category: 'Safety', severity: 'medium', location: '', description: '', immediate_action: '' });
      } else {
        await api.post('/api/training', { ...trnForm, score: Number(trnForm.score || 0) });
      }
      setShowAdd(false);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save record');
    }
  };

  const updatePermit = async (id: number, status: string) => {
    try {
      await api.put(`/api/permits/${id}`, { status });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update permit');
    }
  };

  return (
    <div>
      <PageHeader
        title={mode === 'documents' ? 'Documents & Certificates Library' : 'Safety, PTW & Compliance'}
        subtitle={
          mode === 'documents'
            ? 'Controlled SOPs, statutory certificates, AMC PDFs, and O&M manuals'
            : 'Permit to Work approvals, incident tracking, and safety training records'
        }
        actions={
          <button type="button" onClick={() => setShowAdd(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add {mode === 'documents' ? 'Document' : 'Record'}
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {mode === 'safety' && (
        <div className="flex gap-2 mb-4">
          {(['permits', 'incidents', 'training'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setSubTab(t)} className={subTab === t ? btnPrimary : btnSecondary}>
              {t === 'permits' ? `Permits (${permits.length})` : t === 'incidents' ? `Incidents (${incidents.length})` : `Training (${training.length})`}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : mode === 'documents' ? (
        docs.length === 0 ? <Card><EmptyState title="No documents uploaded" /></Card> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docs.map((d) => (
              <Card key={d.id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600">{d.type}</span>
                    <span className="text-[10px] font-mono text-slate-400">v{d.version || '1.0'}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white mt-1 text-sm">{d.title}</h3>
                  {d.description && <p className="text-xs text-slate-500 mt-1">{d.description}</p>}
                  <div className="text-[11px] text-slate-400 mt-2">
                    Uploaded {formatDate(d.upload_date)}{d.expiry_date ? ` · Exp: ${d.expiry_date}` : ''}
                  </div>
                </div>
                <button type="button" onClick={() => safeOpenUrl(d.url)} className={btnSecondary}>
                  <ExternalLink className="w-3.5 h-3.5" /> Open Document
                </button>
              </Card>
            ))}
          </div>
        )
      ) : subTab === 'permits' ? (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Permit #</th><th className="px-4 py-3">Type / Scope</th><th className="px-4 py-3">Risk</th><th className="px-4 py-3">Status</th>{canApprove && <th className="px-4 py-3 text-right">Approval</th>}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {permits.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{p.permit_number}</td>
                  <td className="px-4 py-3"><div className="font-semibold">{p.permit_type}</div><div className="text-[11px] text-slate-500">{p.description}</div></td>
                  <td className="px-4 py-3"><StatusBadge value={p.risk_level} /></td>
                  <td className="px-4 py-3"><StatusBadge value={p.status} /></td>
                  {canApprove && (
                    <td className="px-4 py-3">
                      {p.status === 'pending' && (
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => updatePermit(p.id, 'approved')} className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600"><CheckCircle2 className="w-4 h-4" /></button>
                          <button type="button" onClick={() => updatePermit(p.id, 'rejected')} className="p-1.5 rounded-lg bg-rose-50 text-rose-600"><XCircle className="w-4 h-4" /></button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      ) : subTab === 'incidents' ? (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Incident</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Severity</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Reported</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {incidents.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3"><div className="font-semibold">{i.title}</div><div className="text-[11px] text-slate-500">{i.location || i.description}</div></td>
                  <td className="px-4 py-3 text-xs">{i.category}</td>
                  <td className="px-4 py-3"><StatusBadge value={i.severity} /></td>
                  <td className="px-4 py-3"><StatusBadge value={i.status} /></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(i.reported_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      ) : (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Topic</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Expiry</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {training.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-semibold">{t.employee_name}</td>
                  <td className="px-4 py-3 text-xs">{t.topic}</td>
                  <td className="px-4 py-3 text-xs font-mono">{t.training_date}</td>
                  <td className="px-4 py-3 text-xs font-mono">{t.expiry_date || '—'}</td>
                  <td className="px-4 py-3 text-xs font-bold">{t.score ?? '—'}%</td>
                  <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Record">
        <form onSubmit={handleSave} className="space-y-3">
          {mode === 'documents' ? (
            <>
              <div><Label required>Title</Label><input required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Type</Label><select value={docForm.type} onChange={(e) => setDocForm({ ...docForm, type: e.target.value })} className={inputCls}><option>SOP</option><option>Certificate</option><option>AMC</option><option>Manual</option><option>Compliance</option></select></div>
                <div><Label>Version</Label><input value={docForm.version} onChange={(e) => setDocForm({ ...docForm, version: e.target.value })} className={inputCls} /></div>
              </div>
              <div><Label required>URL (https:// or relative /path)</Label><input required value={docForm.url} onChange={(e) => setDocForm({ ...docForm, url: e.target.value })} className={inputCls} placeholder="https://example.com/sop.pdf" /></div>
              <div><Label>Expiry Date</Label><input type="date" value={docForm.expiry_date} onChange={(e) => setDocForm({ ...docForm, expiry_date: e.target.value })} className={inputCls} /></div>
              <div><Label>Description</Label><textarea rows={2} value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} className={inputCls} /></div>
            </>
          ) : subTab === 'permits' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Permit Type</Label><select value={ptwForm.permit_type} onChange={(e) => setPtwForm({ ...ptwForm, permit_type: e.target.value })} className={inputCls}><option>Hot Work</option><option>Height Work</option><option>Confined Space</option><option>Electrical LOTO</option><option>Excavation</option></select></div>
                <div><Label>Risk Level</Label><select value={ptwForm.risk_level} onChange={(e) => setPtwForm({ ...ptwForm, risk_level: e.target.value })} className={inputCls}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></div>
              </div>
              <div><Label>Location</Label><input value={ptwForm.location} onChange={(e) => setPtwForm({ ...ptwForm, location: e.target.value })} className={inputCls} /></div>
              <div><Label required>Work Scope & Safety Controls</Label><textarea required rows={3} value={ptwForm.description} onChange={(e) => setPtwForm({ ...ptwForm, description: e.target.value })} className={inputCls} /></div>
            </>
          ) : subTab === 'incidents' ? (
            <>
              <div><Label required>Incident Title</Label><input required value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Category</Label><select value={incForm.category} onChange={(e) => setIncForm({ ...incForm, category: e.target.value })} className={inputCls}><option>Safety</option><option>Near Miss</option><option>Fire</option><option>Electrical</option><option>Environmental</option></select></div>
                <div><Label>Severity</Label><select value={incForm.severity} onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })} className={inputCls}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></div>
              </div>
              <div><Label required>Description</Label><textarea required rows={2} value={incForm.description} onChange={(e) => setIncForm({ ...incForm, description: e.target.value })} className={inputCls} /></div>
              <div><Label>Immediate Action</Label><input value={incForm.immediate_action} onChange={(e) => setIncForm({ ...incForm, immediate_action: e.target.value })} className={inputCls} /></div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div><Label required>Employee Name</Label><input required value={trnForm.employee_name} onChange={(e) => setTrnForm({ ...trnForm, employee_name: e.target.value })} className={inputCls} /></div>
              <div><Label required>Topic</Label><input required value={trnForm.topic} onChange={(e) => setTrnForm({ ...trnForm, topic: e.target.value })} className={inputCls} /></div>
              <div><Label>Trainer</Label><input value={trnForm.trainer} onChange={(e) => setTrnForm({ ...trnForm, trainer: e.target.value })} className={inputCls} /></div>
              <div><Label>Score (%)</Label><input type="number" min="0" max="100" value={trnForm.score} onChange={(e) => setTrnForm({ ...trnForm, score: e.target.value })} className={inputCls} /></div>
              <div><Label required>Training Date</Label><input required type="date" value={trnForm.training_date} onChange={(e) => setTrnForm({ ...trnForm, training_date: e.target.value })} className={inputCls} /></div>
              <div><Label>Expiry Date</Label><input type="date" value={trnForm.expiry_date} onChange={(e) => setTrnForm({ ...trnForm, expiry_date: e.target.value })} className={inputCls} /></div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
