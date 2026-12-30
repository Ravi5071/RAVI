import React, { useEffect, useState } from 'react';
import { Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api, formatDateTime } from '../api';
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

export function OperationsView({
  orgKey,
  section,
}: {
  orgKey: number;
  section: 'meter-readings' | 'logbooks' | 'rounds' | 'sustainability';
}) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [meterForm, setMeterForm] = useState({ meter_type: 'HT Energy', reading: '', unit: 'kWh', remarks: '' });
  const [logForm, setLogForm] = useState({ type: 'DG Running', shift: 'Morning', parameter: '', value: '', remarks: '' });
  const [roundForm, setRoundForm] = useState({ name: '', round_type: 'security', location: '', frequency: 'Daily', items: 'Perimeter Gate, Fire Exit, Pump Room, Lighting' });
  const [sustForm, setSustForm] = useState({ record_date: new Date().toISOString().slice(0, 10), energy_kwh: '', solar_kwh: '', water_kl: '', waste_kg: '', diesel_liters: '', notes: '' });
  const [activeRound, setActiveRound] = useState<any | null>(null);
  const [roundChecks, setRoundChecks] = useState<Record<string, string>>({});

  const endpointMap = {
    'meter-readings': '/api/meter-readings',
    logbooks: '/api/logbooks',
    rounds: '/api/rounds',
    sustainability: '/api/sustainability',
  };

  const titleMap = {
    'meter-readings': 'Meter Readings & Consumption',
    logbooks: 'Operational Logbooks & Shift Handover',
    rounds: 'Rounds & Patrol Management',
    sustainability: 'Sustainability & Utility Tracking',
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<any[]>(endpointMap[section]);
      setRows(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey, section]);

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (section === 'meter-readings') {
        await api.post('/api/meter-readings', { ...meterForm, reading: Number(meterForm.reading) });
      } else if (section === 'logbooks') {
        await api.post('/api/logbooks', {
          type: logForm.type,
          shift: logForm.shift,
          data: { parameter: logForm.parameter, value: logForm.value, remarks: logForm.remarks },
        });
      } else if (section === 'rounds') {
        await api.post('/api/rounds', roundForm);
      } else {
        await api.post('/api/sustainability', {
          ...sustForm,
          energy_kwh: Number(sustForm.energy_kwh || 0),
          solar_kwh: Number(sustForm.solar_kwh || 0),
          water_kl: Number(sustForm.water_kl || 0),
          waste_kg: Number(sustForm.waste_kg || 0),
          diesel_liters: Number(sustForm.diesel_liters || 0),
        });
      }
      setShowAdd(false);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const completeRound = async () => {
    if (!activeRound) return;
    const results = (activeRound.items || []).map((item: string) => ({ item, status: roundChecks[item] || 'ok' }));
    try {
      await api.post(`/api/rounds/${activeRound.id}/complete`, { results });
      setActiveRound(null);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to complete round');
    }
  };

  return (
    <div>
      <PageHeader
        title={titleMap[section]}
        subtitle="Real-time facility logs with automated delta and anomaly flagging"
        actions={
          <button type="button" onClick={() => setShowAdd(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add Entry
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <Card><EmptyState title="No records yet" description="Add your first operational entry." /></Card>
      ) : section === 'rounds' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.map((r) => (
            <Card key={r.id} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">{r.name}</h3>
                  <StatusBadge value={r.status} />
                </div>
                <div className="text-xs text-slate-500 mt-1">{r.location || 'Site-wide'} · {r.frequency}</div>
                <div className="text-xs mt-2">
                  Checkpoints: <strong>{(r.items || []).length}</strong>
                  {r.last_score !== null && r.last_score !== undefined ? ` · Last Score: ${r.last_score}%` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveRound(r);
                  setRoundChecks({});
                }}
                className={btnPrimary}
              >
                <CheckCircle2 className="w-4 h-4" /> Complete Round
              </button>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                {section === 'meter-readings' && (
                  <tr>
                    <th className="px-4 py-3">Meter</th>
                    <th className="px-4 py-3">Previous</th>
                    <th className="px-4 py-3">Reading</th>
                    <th className="px-4 py-3">Consumption</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                )}
                {section === 'logbooks' && (
                  <tr>
                    <th className="px-4 py-3">Log Type</th>
                    <th className="px-4 py-3">Shift</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3">Technician</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                )}
                {section === 'sustainability' && (
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Grid (kWh)</th>
                    <th className="px-4 py-3 text-right">Solar (kWh)</th>
                    <th className="px-4 py-3 text-right">Water (kL)</th>
                    <th className="px-4 py-3 text-right">Waste (kg)</th>
                    <th className="px-4 py-3 text-right">Diesel (L)</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) =>
                  section === 'meter-readings' ? (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold">{r.meter_type}</td>
                      <td className="px-4 py-3 font-mono text-xs">{r.previous_reading ?? '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs font-bold">{r.reading} {r.unit}</td>
                      <td className="px-4 py-3 font-mono text-xs text-sky-600">{r.consumption ?? 0} {r.unit}</td>
                      <td className="px-4 py-3">
                        {r.is_abnormal ? (
                          <span className="inline-flex items-center gap-1 text-rose-600 text-xs font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Abnormal
                          </span>
                        ) : (
                          <StatusBadge value="ok" />
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(r.timestamp)}</td>
                    </tr>
                  ) : section === 'logbooks' ? (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold">{r.type}</td>
                      <td className="px-4 py-3 text-xs">{r.shift}</td>
                      <td className="px-4 py-3 text-xs font-mono">{JSON.stringify(r.data)}</td>
                      <td className="px-4 py-3 text-xs">{r.technician_name || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(r.timestamp)}</td>
                    </tr>
                  ) : (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{r.record_date}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{r.energy_kwh}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-emerald-600">{r.solar_kwh}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-sky-600">{r.water_kl}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{r.waste_kg}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-amber-600">{r.diesel_liters}</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title={`Add ${titleMap[section]}`}>
        <form onSubmit={submitAdd} className="space-y-3">
          {section === 'meter-readings' && (
            <>
              <div>
                <Label required>Meter Type</Label>
                <select value={meterForm.meter_type} onChange={(e) => setMeterForm({ ...meterForm, meter_type: e.target.value })} className={inputCls}>
                  <option>HT Energy</option><option>Water Supply</option><option>STP Treated</option><option>Diesel Tank</option><option>Solar Export</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Reading</Label><input required type="number" step="any" value={meterForm.reading} onChange={(e) => setMeterForm({ ...meterForm, reading: e.target.value })} className={inputCls} /></div>
                <div><Label>Unit</Label><input value={meterForm.unit} onChange={(e) => setMeterForm({ ...meterForm, unit: e.target.value })} className={inputCls} /></div>
              </div>
              <div><Label>Remarks</Label><input value={meterForm.remarks} onChange={(e) => setMeterForm({ ...meterForm, remarks: e.target.value })} className={inputCls} /></div>
            </>
          )}
          {section === 'logbooks' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Logbook Type</Label>
                  <select value={logForm.type} onChange={(e) => setLogForm({ ...logForm, type: e.target.value })} className={inputCls}>
                    <option>DG Running</option><option>Fire Diesel Pump</option><option>Chiller Log</option><option>Shift Handover</option>
                  </select>
                </div>
                <div><Label>Shift</Label>
                  <select value={logForm.shift} onChange={(e) => setLogForm({ ...logForm, shift: e.target.value })} className={inputCls}>
                    <option>Morning</option><option>Afternoon</option><option>Night</option><option>General</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Parameter / Event</Label><input required value={logForm.parameter} onChange={(e) => setLogForm({ ...logForm, parameter: e.target.value })} className={inputCls} placeholder="Run Hours / Handover" /></div>
                <div><Label required>Reading / Value</Label><input required value={logForm.value} onChange={(e) => setLogForm({ ...logForm, value: e.target.value })} className={inputCls} placeholder="4.5 hrs" /></div>
              </div>
              <div><Label>Remarks</Label><textarea rows={2} value={logForm.remarks} onChange={(e) => setLogForm({ ...logForm, remarks: e.target.value })} className={inputCls} /></div>
            </>
          )}
          {section === 'rounds' && (
            <>
              <div><Label required>Round Name</Label><input required value={roundForm.name} onChange={(e) => setRoundForm({ ...roundForm, name: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Location</Label><input value={roundForm.location} onChange={(e) => setRoundForm({ ...roundForm, location: e.target.value })} className={inputCls} /></div>
                <div><Label>Frequency</Label><select value={roundForm.frequency} onChange={(e) => setRoundForm({ ...roundForm, frequency: e.target.value })} className={inputCls}><option>Hourly</option><option>Shift</option><option>Daily</option><option>Weekly</option></select></div>
              </div>
              <div><Label>Checkpoints (comma-separated)</Label><textarea rows={2} value={roundForm.items} onChange={(e) => setRoundForm({ ...roundForm, items: e.target.value })} className={inputCls} /></div>
            </>
          )}
          {section === 'sustainability' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label required>Date</Label><input type="date" required value={sustForm.record_date} onChange={(e) => setSustForm({ ...sustForm, record_date: e.target.value })} className={inputCls} /></div>
              <div><Label>Grid Energy (kWh)</Label><input type="number" step="any" value={sustForm.energy_kwh} onChange={(e) => setSustForm({ ...sustForm, energy_kwh: e.target.value })} className={inputCls} /></div>
              <div><Label>Solar Generation (kWh)</Label><input type="number" step="any" value={sustForm.solar_kwh} onChange={(e) => setSustForm({ ...sustForm, solar_kwh: e.target.value })} className={inputCls} /></div>
              <div><Label>Water (kL)</Label><input type="number" step="any" value={sustForm.water_kl} onChange={(e) => setSustForm({ ...sustForm, water_kl: e.target.value })} className={inputCls} /></div>
              <div><Label>Waste (kg)</Label><input type="number" step="any" value={sustForm.waste_kg} onChange={(e) => setSustForm({ ...sustForm, waste_kg: e.target.value })} className={inputCls} /></div>
              <div><Label>Diesel (L)</Label><input type="number" step="any" value={sustForm.diesel_liters} onChange={(e) => setSustForm({ ...sustForm, diesel_liters: e.target.value })} className={inputCls} /></div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Entry</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!activeRound} onClose={() => setActiveRound(null)} title={`Complete Round — ${activeRound?.name || ''}`}>
        {activeRound && (
          <div className="space-y-3">
            {(activeRound.items || []).map((item: string) => (
              <div key={item} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <span className="text-xs font-semibold">{item}</span>
                <div className="flex gap-1.5">
                  {['ok', 'issue'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRoundChecks((p) => ({ ...p, [item]: st }))}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold uppercase ${
                        (roundChecks[item] || 'ok') === st
                          ? st === 'issue' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setActiveRound(null)} className={btnSecondary}>Cancel</button>
              <button type="button" onClick={completeRound} className={btnPrimary}>Submit Round</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
