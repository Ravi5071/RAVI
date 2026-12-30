import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, Save } from 'lucide-react';
import { api } from '../api';
import type { ChecklistField, ChecklistTemplate } from '../types';
import {
  Card,
  PageHeader,
  StatusBadge,
  Modal,
  ErrorBanner,
  LoadingState,
  Label,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui';

const FIELD_TYPES: Array<{ value: ChecklistField['type']; label: string }> = [
  { value: 'ok_not_ok', label: 'OK / Not OK' },
  { value: 'pass_fail', label: 'Pass / Fail' },
  { value: 'yes_no', label: 'Yes / No' },
  { value: 'text', label: 'Short Text' },
  { value: 'textarea', label: 'Remarks (Long Text)' },
  { value: 'number', label: 'Number' },
  { value: 'meter', label: 'Meter Reading' },
  { value: 'select', label: 'Dropdown Select' },
  { value: 'multi_select', label: 'Multi Select' },
  { value: 'rating', label: 'Rating (1–5)' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'date', label: 'Date' },
  { value: 'time', label: 'Time' },
  { value: 'datetime', label: 'Date & Time' },
  { value: 'photo_url', label: 'Photo URL' },
  { value: 'signature', label: 'Signature' },
];

export function ChecklistConfigView({ orgKey }: { orgKey: number }) {
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ChecklistTemplate | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('MEP');
  const [frequency, setFrequency] = useState('Daily');
  const [fields, setFields] = useState<ChecklistField[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const t = await api.get<ChecklistTemplate[]>('/api/checklist-templates');
      setTemplates(t);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setCategory('MEP');
    setFrequency('Daily');
    setFields([{ id: `f_${Date.now()}`, label: 'General Visual Condition', type: 'ok_not_ok', required: true }]);
    setShowModal(true);
  };

  const openEdit = (t: ChecklistTemplate) => {
    setEditing(t);
    setName(t.name);
    setCategory(t.category);
    setFrequency(t.frequency);
    setFields(t.fields.map((f, i) => ({ ...f, id: f.id || `f_${i}` })));
    setShowModal(true);
  };

  const addField = () => {
    setFields((p) => [...p, { id: `f_${Date.now()}_${p.length}`, label: '', type: 'ok_not_ok', required: false }]);
  };

  const updateField = (idx: number, patch: Partial<ChecklistField>) => {
    setFields((p) => p.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = { name, category, frequency, fields: fields.filter((f) => f.label.trim()) };
      if (editing) await api.put(`/api/checklist-templates/${editing.id}`, payload);
      else await api.post('/api/checklist-templates', payload);
      setShowModal(false);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save template');
    }
  };

  const archive = async (id: number) => {
    if (!window.confirm('Archive this checklist template? Historical submissions will be preserved.')) return;
    try {
      await api.del(`/api/checklist-templates/${id}`);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to archive template');
    }
  };

  return (
    <div>
      <PageHeader
        title="Checklist Configuration Builder"
        subtitle="Create, edit, version, and arrange inspection checklists with dynamic thresholds and mandatory rules"
        actions={
          <button type="button" onClick={openNew} className={btnPrimary}>
            <Plus className="w-4 h-4" /> New Template
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Template Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Frequency</th>
                  <th className="px-4 py-3">Fields</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {templates.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{t.name}</td>
                    <td className="px-4 py-3 text-xs">{t.category}</td>
                    <td className="px-4 py-3 text-xs">{t.frequency}</td>
                    <td className="px-4 py-3 text-xs">{t.fields.length} items</td>
                    <td className="px-4 py-3 font-mono text-xs">v{t.version || 1}</td>
                    <td className="px-4 py-3"><StatusBadge value={t.status || 'published'} /></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => openEdit(t)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sky-600" title="Edit">
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => archive(t.id)} className="p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600" title="Archive">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editing ? `Edit Checklist: ${editing.name}` : 'Create Checklist Template'} maxWidth="max-w-3xl">
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <Label required>Template Name</Label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <Label>Category</Label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                <option>MEP</option><option>Fire</option><option>HK</option><option>Safety</option><option>Custom</option>
              </select>
            </div>
            <div>
              <Label>Frequency</Label>
              <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className={inputCls}>
                <option>Daily</option><option>Shift</option><option>Weekly</option><option>Monthly</option><option>Quarterly</option><option>Annual</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Inspection Fields ({fields.length})</span>
              <button type="button" onClick={addField} className={btnSecondary}>
                <Plus className="w-3.5 h-3.5" /> Add Field
              </button>
            </div>
            {fields.map((f, idx) => (
              <div key={f.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-5">
                  <Label>Question / Parameter</Label>
                  <input required value={f.label} onChange={(e) => updateField(idx, { label: e.target.value })} className={inputCls} placeholder="e.g. Battery Voltage" />
                </div>
                <div className="sm:col-span-3">
                  <Label>Input Type</Label>
                  <select value={f.type} onChange={(e) => updateField(idx, { type: e.target.value as ChecklistField['type'] })} className={inputCls}>
                    {FIELD_TYPES.map((ft) => <option key={ft.value} value={ft.value}>{ft.label}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <Label>Unit / Opts</Label>
                  <input
                    value={f.type === 'select' || f.type === 'multi_select' ? (f.options || []).join(',') : (f.unit || '')}
                    onChange={(e) =>
                      f.type === 'select' || f.type === 'multi_select'
                        ? updateField(idx, { options: e.target.value.split(',').map((s) => s.trim()) })
                        : updateField(idx, { unit: e.target.value })
                    }
                    className={inputCls}
                    placeholder={f.type === 'select' ? 'A,B,C' : 'kWh / V'}
                  />
                </div>
                <div className="sm:col-span-1 flex items-center justify-center pb-2">
                  <label className="text-[10px] font-semibold flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={!!f.required} onChange={(e) => updateField(idx, { required: e.target.checked })} /> Req
                  </label>
                </div>
                <div className="sm:col-span-1 flex justify-end pb-1">
                  <button type="button" onClick={() => setFields((p) => p.filter((_, i) => i !== idx))} className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {(f.type === 'number' || f.type === 'meter') && (
                  <div className="sm:col-span-12 flex gap-3 pt-1">
                    <div className="w-32">
                      <input type="number" step="any" placeholder="Min" value={f.min ?? ''} onChange={(e) => updateField(idx, { min: e.target.value === '' ? undefined : Number(e.target.value) })} className={inputCls} />
                    </div>
                    <div className="w-32">
                      <input type="number" step="any" placeholder="Max" value={f.max ?? ''} onChange={(e) => updateField(idx, { max: e.target.value === '' ? undefined : Number(e.target.value) })} className={inputCls} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowModal(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}><Save className="w-4 h-4" /> Save Template</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
