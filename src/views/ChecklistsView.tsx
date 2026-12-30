import React, { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, QrCode, Printer, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, formatDateTime, printQrLabel } from '../api';
import type { Asset, ChecklistField, ChecklistSubmission, ChecklistTemplate, User } from '../types';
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
  btnDanger,
} from '../components/ui';

export function ChecklistsView({
  orgKey,
  user,
  initialTemplateId = null,
  onClearInitialTemplate,
}: {
  orgKey: number;
  user: User;
  initialTemplateId?: number | null;
  onClearInitialTemplate?: () => void;
}) {
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [submissions, setSubmissions] = useState<ChecklistSubmission[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [viewMode, setViewMode] = useState<'templates' | 'history'>('templates');

  const [activeTpl, setActiveTpl] = useState<ChecklistTemplate | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [signature, setSignature] = useState(user.name);
  const [exceptionNotes, setExceptionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [qrTpl, setQrTpl] = useState<ChecklistTemplate | null>(null);
  const qrRef = useRef<SVGSVGElement | null>(null);

  const isReviewer = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'safety_officer'].includes(user.role);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, s, a] = await Promise.all([
        api.get<ChecklistTemplate[]>(`/api/checklist-templates${categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : ''}`),
        api.get<ChecklistSubmission[]>('/api/checklists/all'),
        api.get<Asset[]>('/api/assets'),
      ]);
      setTemplates(t);
      setSubmissions(s);
      setAssets(a);
      if (initialTemplateId) {
        const found = t.find((x) => x.id === initialTemplateId);
        if (found) openRunner(found);
        onClearInitialTemplate?.();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load checklists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey, categoryFilter]);

  const openRunner = (tpl: ChecklistTemplate) => {
    setActiveTpl(tpl);
    setSelectedAssetId(tpl.assigned_asset_id ? String(tpl.assigned_asset_id) : '');
    setAnswers({});
    setExceptionNotes('');
    setSignature(user.name);
    setToast(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTpl) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post<{ id: number; has_exceptions: boolean; exceptions: string[] }>('/api/checklists', {
        template_id: activeTpl.id,
        asset_id: selectedAssetId ? Number(selectedAssetId) : null,
        data: answers,
        signature,
        exception_notes: exceptionNotes || undefined,
        idempotency_key: `${user.id}-${activeTpl.id}-${Date.now()}`,
      });
      setActiveTpl(null);
      setToast(
        res.has_exceptions
          ? `Checklist #${res.id} submitted with ${res.exceptions.length} flagged exception(s) for supervisor review.`
          : `Checklist #${res.id} submitted cleanly with 100% compliance.`
      );
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: number, status: 'approved' | 'rejected') => {
    try {
      await api.post(`/api/checklists/${id}/review`, { status });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const renderFieldInput = (field: ChecklistField) => {
    const val = answers[field.id] ?? '';
    const setVal = (v: any) => setAnswers((p) => ({ ...p, [field.id]: v }));

    switch (field.type) {
      case 'ok_not_ok':
        return (
          <div className="flex gap-2">
            {['OK', 'Not OK', 'N/A'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setVal(opt)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${
                  val === opt
                    ? opt === 'Not OK'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        );
      case 'pass_fail':
        return (
          <div className="flex gap-2">
            {['Pass', 'Fail', 'N/A'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setVal(opt)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${
                  val === opt
                    ? opt === 'Fail'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        );
      case 'yes_no':
        return (
          <div className="flex gap-2">
            {['Yes', 'No'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setVal(opt)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${
                  val === opt
                    ? opt === 'No'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-sky-600 text-white border-sky-600'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        );
      case 'select':
        return (
          <select value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required}>
            <option value="">— Select —</option>
            {(field.options || ['OK', 'Not OK']).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        );
      case 'multi_select':
        return (
          <div className="flex flex-wrap gap-2">
            {(field.options || []).map((o) => {
              const selected: string[] = Array.isArray(val) ? val : [];
              const on = selected.includes(o);
              return (
                <button
                  key={o}
                  type="button"
                  onClick={() => setVal(on ? selected.filter((x) => x !== o) : [...selected, o])}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${on ? 'bg-sky-600 text-white border-sky-600' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  {o}
                </button>
              );
            })}
          </div>
        );
      case 'rating':
        return (
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setVal(n)}
                className={`w-10 h-10 rounded-xl font-bold text-sm border ${Number(val) === n ? 'bg-amber-500 text-white border-amber-500' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {n}
              </button>
            ))}
          </div>
        );
      case 'checkbox':
        return (
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!val} onChange={(e) => setVal(e.target.checked)} className="w-4 h-4 accent-sky-600" />
            <span>Confirmed</span>
          </label>
        );
      case 'textarea':
        return <textarea rows={2} value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required} />;
      case 'number':
      case 'meter':
        return (
          <div className="flex items-center gap-2">
            <input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required} />
            {field.unit && <span className="text-xs font-semibold text-slate-500 shrink-0">{field.unit}</span>}
          </div>
        );
      case 'date':
        return <input type="date" value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required} />;
      case 'time':
        return <input type="time" value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required} />;
      case 'datetime':
        return <input type="datetime-local" value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required} />;
      default:
        return <input type="text" value={val} onChange={(e) => setVal(e.target.value)} className={inputCls} required={field.required} placeholder={field.type === 'photo_url' ? 'https://...' : ''} />;
    }
  };

  return (
    <div>
      <PageHeader
        title="Inspections & Checklists"
        subtitle="Execute MEP, Fire Safety, Housekeeping, and custom checklists with automated exception detection"
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => setViewMode('templates')} className={viewMode === 'templates' ? btnPrimary : btnSecondary}>
              Templates ({templates.length})
            </button>
            <button type="button" onClick={() => setViewMode('history')} className={viewMode === 'history' ? btnPrimary : btnSecondary}>
              Submissions ({submissions.length})
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {toast && (
        <div className="mb-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {toast}
        </div>
      )}

      {viewMode === 'templates' && (
        <div className="flex gap-1.5 flex-wrap mb-4">
          {['', 'MEP', 'Fire', 'HK', 'Safety', 'Custom'].map((cat) => (
            <button
              key={cat || 'all'}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                categoryFilter === cat
                  ? 'bg-sky-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat || 'All Categories'}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : viewMode === 'templates' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <Card key={tpl.id} className="p-4 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      {tpl.category} · {tpl.frequency}
                    </span>
                    <h3 className="font-bold text-slate-900 dark:text-white mt-0.5">{tpl.name}</h3>
                  </div>
                  <button type="button" onClick={() => setQrTpl(tpl)} title="Template QR" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sky-600">
                    <QrCode className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  {tpl.fields.length} inspection points · v{tpl.version || 1}
                </p>
              </div>
              <button type="button" onClick={() => openRunner(tpl)} className={btnPrimary}>
                <ClipboardCheck className="w-4 h-4" /> Start Inspection
              </button>
            </Card>
          ))}
        </div>
      ) : submissions.length === 0 ? (
        <Card><EmptyState title="No checklists submitted yet" /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Checklist</th>
                  <th className="px-4 py-3">Technician</th>
                  <th className="px-4 py-3">Exceptions</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Submitted</th>
                  {isReviewer && <th className="px-4 py-3 text-right">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {submissions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{sub.template_name || sub.category}</div>
                      <div className="text-[11px] text-slate-500">{sub.asset_name || sub.type}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{sub.technician_name || '—'}</td>
                    <td className="px-4 py-3 text-xs">
                      {sub.has_exceptions ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> {sub.exception_notes || 'Flagged'}
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-semibold">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3"><StatusBadge value={sub.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(sub.timestamp)}</td>
                    {isReviewer && (
                      <td className="px-4 py-3">
                        {sub.status === 'submitted' ? (
                          <div className="flex justify-end gap-1">
                            <button type="button" onClick={() => handleReview(sub.id, 'approved')} className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100" title="Approve">
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => handleReview(sub.id, 'rejected')} className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100" title="Reject">
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="text-right text-[11px] text-slate-400">{sub.reviewer_name || 'Done'}</div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Checklist Runner Modal */}
      <Modal open={!!activeTpl} onClose={() => setActiveTpl(null)} title={activeTpl?.name || 'Run Checklist'} maxWidth="max-w-2xl">
        {activeTpl && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Linked Asset (optional)</Label>
              <select value={selectedAssetId} onChange={(e) => setSelectedAssetId(e.target.value)} className={inputCls}>
                <option value="">— Site / General —</option>
                {assets.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.location})</option>)}
              </select>
            </div>

            <div className="space-y-3">
              {activeTpl.fields.map((field, idx) => (
                <div key={field.id || idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                  <Label required={field.required}>
                    {idx + 1}. {field.label}
                    {field.min !== undefined || field.max !== undefined ? (
                      <span className="ml-2 text-[10px] text-slate-400 font-normal">
                        Range: {field.min ?? '—'} to {field.max ?? '—'} {field.unit || ''}
                      </span>
                    ) : null}
                  </Label>
                  {renderFieldInput(field)}
                </div>
              ))}
            </div>

            <div>
              <Label>Additional Remarks / Exceptions</Label>
              <textarea rows={2} value={exceptionNotes} onChange={(e) => setExceptionNotes(e.target.value)} className={inputCls} placeholder="Note any abnormal readings or observations…" />
            </div>
            <div>
              <Label required>Digital Sign-off (Technician Name)</Label>
              <input required value={signature} onChange={(e) => setSignature(e.target.value)} className={inputCls} />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setActiveTpl(null)} className={btnSecondary}>Cancel</button>
              <button type="submit" disabled={submitting} className={btnPrimary}>
                {submitting ? 'Submitting…' : 'Submit Inspection'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Template QR Modal */}
      <Modal open={!!qrTpl} onClose={() => setQrTpl(null)} title={`Checklist QR — ${qrTpl?.name || ''}`} maxWidth="max-w-sm">
        {qrTpl && (
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="p-4 bg-white rounded-2xl border-2 border-slate-200">
              <QRCodeSVG ref={qrRef} value={qrTpl.qr_token || `CHK-${qrTpl.id}`} size={180} />
            </div>
            <div className="font-mono text-sm font-bold">{qrTpl.qr_token}</div>
            <div className="flex gap-2">
              <button type="button" onClick={() => printQrLabel(qrTpl.name, `${qrTpl.category} · ${qrTpl.frequency}`, qrTpl.qr_token || '', qrRef.current)} className={btnPrimary}>
                <Printer className="w-4 h-4" /> Print QR
              </button>
              <button type="button" onClick={() => setQrTpl(null)} className={btnDanger}>Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
