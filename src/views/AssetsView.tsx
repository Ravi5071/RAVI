import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  QrCode,
  Printer,
  RefreshCw,
  Ban,
  Eye,
  Building2,
  GitBranch,
  Layers,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, formatDate, formatDateTime, printQrLabel, safeOpenUrl } from '../api';
import type { Asset, Site, Department, User } from '../types';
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

export function AssetsView({
  orgKey,
  user,
  mode = 'registry',
  initialAssetId = null,
  onClearInitialAsset,
}: {
  orgKey: number;
  user: User;
  mode?: 'registry' | 'hierarchy';
  initialAssetId?: number | null;
  onClearInitialAsset?: () => void;
}) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [hierarchy, setHierarchy] = useState<{ tree: any[]; orphanAssets: Asset[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({
    name: '',
    asset_code: '',
    category: 'MEP',
    type: 'Chiller',
    location: '',
    building: '',
    floor: '',
    manufacturer: '',
    model: '',
    serial_number: '',
    capacity: '',
    amc_status: 'Under AMC',
    amc_vendor: '',
    amc_expiry: '',
    criticality: 'medium',
    site_id: '',
    department_id: '',
  });

  const [detailAsset, setDetailAsset] = useState<any | null>(null);
  const [detailTab, setDetailTab] = useState('overview');
  const [qrTarget, setQrTarget] = useState<Asset | null>(null);
  const qrRef = useRef<SVGSVGElement | null>(null);

  const canEdit = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'engineer'].includes(user.role);
  const isAdmin = ['super_admin', 'admin'].includes(user.role);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [a, s, d, h] = await Promise.all([
        api.get<Asset[]>(`/api/assets?search=${encodeURIComponent(search)}&category=${encodeURIComponent(catFilter)}`),
        api.get<Site[]>('/api/sites'),
        api.get<Department[]>('/api/departments'),
        api.get<{ tree: any[]; orphanAssets: Asset[] }>('/api/assets/hierarchy'),
      ]);
      setAssets(a);
      setSites(s);
      setDepartments(d);
      setHierarchy(h);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orgKey, catFilter]);

  useEffect(() => {
    if (initialAssetId) {
      openDetails(initialAssetId);
      onClearInitialAsset?.();
    }
  }, [initialAssetId]);

  const openDetails = async (assetId: number) => {
    try {
      const d = await api.get(`/api/assets/${assetId}/details`);
      setDetailAsset(d);
      setDetailTab('overview');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch asset details');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/api/assets', {
        ...form,
        site_id: form.site_id ? Number(form.site_id) : null,
        department_id: form.department_id ? Number(form.department_id) : null,
      });
      setShowAdd(false);
      setForm({
        name: '', asset_code: '', category: 'MEP', type: 'Equipment', location: '', building: '', floor: '',
        manufacturer: '', model: '', serial_number: '', capacity: '', amc_status: 'Under AMC', amc_vendor: '',
        amc_expiry: '', criticality: 'medium', site_id: '', department_id: '',
      });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create asset');
    }
  };

  const handleRegenQr = async (asset: Asset) => {
    try {
      const res = await api.post<{ qr_token: string }>(`/api/assets/${asset.id}/qr/regenerate`);
      setQrTarget({ ...asset, qr_token: res.qr_token, qr_revoked: 0 });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate QR');
    }
  };

  const handleRevokeQr = async (asset: Asset) => {
    try {
      await api.post(`/api/assets/${asset.id}/qr/revoke`);
      setQrTarget({ ...asset, qr_revoked: 1 });
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to revoke QR');
    }
  };

  const detailTabs = [
    'overview', 'workOrders', 'pmPlans', 'checklists', 'meterReadings', 'amcContracts', 'documents', 'incidents', 'permits', 'qrScans',
  ];

  return (
    <div>
      <PageHeader
        title={mode === 'hierarchy' ? 'Asset Hierarchy' : 'Asset Registry'}
        subtitle={
          mode === 'hierarchy'
            ? 'Site → Department → Equipment tree with live operational status'
            : 'Complete equipment register, QR tag management, and 10-tab lifecycle history'
        }
        actions={
          canEdit && (
            <button type="button" onClick={() => setShowAdd(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Register Asset
            </button>
          )
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {mode === 'registry' && (
        <Card className="p-4 mb-4 flex flex-col sm:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load();
            }}
            className="flex-1 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, location, serial, QR token…"
                className={`${inputCls} pl-9`}
              />
            </div>
            <button type="submit" className={btnSecondary}>Search</button>
          </form>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={`${inputCls} sm:w-44`}>
            <option value="">All Categories</option>
            <option value="MEP">MEP</option>
            <option value="HVAC">HVAC</option>
            <option value="Electrical">Electrical</option>
            <option value="Fire Safety">Fire Safety</option>
            <option value="Plumbing">Plumbing</option>
            <option value="Vertical Transport">Vertical Transport</option>
          </select>
        </Card>
      )}

      {loading ? (
        <LoadingState />
      ) : mode === 'hierarchy' ? (
        <div className="space-y-4">
          {(hierarchy?.tree || []).map((site) => (
            <Card key={site.id} className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <Building2 className="w-5 h-5 text-sky-500" />
                <h3 className="font-bold text-slate-900 dark:text-white">{site.name}</h3>
                <span className="text-xs font-mono text-slate-500">({site.code})</span>
              </div>
              <div className="pl-5 border-l-2 border-slate-200 dark:border-slate-700 space-y-3">
                {(site.departments || []).map((dept: any) => (
                  <div key={dept.id}>
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      <Layers className="w-4 h-4 text-indigo-500" /> {dept.name}
                      <span className="text-[11px] text-slate-400">({dept.assets.length} assets)</span>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pl-5">
                      {dept.assets.map((a: Asset) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => openDetails(a.id)}
                          className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-800/40 transition"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{a.name}</div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-[10px] font-mono text-slate-500">{a.asset_code}</span>
                            <StatusBadge value={a.operational_status} />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {(site.unassignedAssets || []).length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1.5 flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5" /> Site-level Assets
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pl-5">
                      {site.unassignedAssets.map((a: Asset) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => openDetails(a.id)}
                          className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-800/40 transition"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{a.name}</div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-[10px] font-mono text-slate-500">{a.asset_code}</span>
                            <StatusBadge value={a.operational_status} />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : assets.length === 0 ? (
        <Card>
          <EmptyState title="No assets found" description="Try clearing your filters or register a new facility asset." />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">AMC</th>
                  <th className="px-4 py-3">Criticality</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {assets.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{a.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{a.asset_code || a.qr_token}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{a.category || a.type}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {a.location || '—'}
                      {a.site_name ? <div className="text-[10px] text-slate-400">{a.site_name}</div> : null}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-medium">{a.amc_status || 'Non-AMC'}</span>
                      {a.amc_expiry && <div className="text-[10px] text-slate-400">Exp: {a.amc_expiry}</div>}
                    </td>
                    <td className="px-4 py-3"><StatusBadge value={a.criticality} /></td>
                    <td className="px-4 py-3"><StatusBadge value={a.operational_status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => setQrTarget(a)} title="QR Tag" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sky-600">
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => openDetails(a.id)} title="View Details" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">
                          <Eye className="w-4 h-4" />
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

      {/* Register Asset Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Register New Asset">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <Label required>Asset Name</Label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g. DG Set #2 (750 kVA)" />
          </div>
          <div>
            <Label>Asset Code</Label>
            <input value={form.asset_code} onChange={(e) => setForm({ ...form, asset_code: e.target.value })} className={inputCls} placeholder="Auto-generated if blank" />
          </div>
          <div>
            <Label>Category</Label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
              <option>MEP</option><option>HVAC</option><option>Electrical</option><option>Fire Safety</option><option>Plumbing</option><option>Vertical Transport</option>
            </select>
          </div>
          <div>
            <Label>Site</Label>
            <select value={form.site_id} onChange={(e) => setForm({ ...form, site_id: e.target.value })} className={inputCls}>
              <option value="">— Select Site —</option>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Department</Label>
            <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className={inputCls}>
              <option value="">— Select Dept —</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Location / Room</Label>
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className={inputCls} placeholder="Basement 1 Utility Yard" />
          </div>
          <div>
            <Label>Manufacturer</Label>
            <input value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} className={inputCls} />
          </div>
          <div>
            <Label>Model / Capacity</Label>
            <input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={inputCls} />
          </div>
          <div>
            <Label>Serial Number</Label>
            <input value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} className={inputCls} />
          </div>
          <div>
            <Label>AMC Status</Label>
            <select value={form.amc_status} onChange={(e) => setForm({ ...form, amc_status: e.target.value })} className={inputCls}>
              <option>Under AMC</option><option>Non-AMC</option><option>Warranty</option>
            </select>
          </div>
          <div>
            <Label>Criticality</Label>
            <select value={form.criticality} onChange={(e) => setForm({ ...form, criticality: e.target.value })} className={inputCls}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <Label>AMC Expiry</Label>
            <input type="date" value={form.amc_expiry} onChange={(e) => setForm({ ...form, amc_expiry: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Asset</button>
          </div>
        </form>
      </Modal>

      {/* QR Tag Modal */}
      <Modal open={!!qrTarget} onClose={() => setQrTarget(null)} title={`Asset QR Tag — ${qrTarget?.name || ''}`} maxWidth="max-w-sm">
        {qrTarget && (
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="p-4 bg-white rounded-2xl border-2 border-slate-200">
              <QRCodeSVG
                ref={qrRef}
                value={qrTarget.qr_token || qrTarget.qr_code || qrTarget.asset_code || String(qrTarget.id)}
                size={180}
                level="M"
              />
            </div>
            <div>
              <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {qrTarget.qr_token || qrTarget.asset_code}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{qrTarget.location}</div>
              {Number(qrTarget.qr_revoked) === 1 && (
                <div className="mt-2"><StatusBadge value="revoked" /></div>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2 w-full pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => printQrLabel(qrTarget.name, qrTarget.location || '', qrTarget.qr_token || qrTarget.asset_code || '', qrRef.current)}
                className={btnPrimary}
              >
                <Printer className="w-4 h-4" /> Print Label
              </button>
              {canEdit && (
                <button type="button" onClick={() => handleRegenQr(qrTarget)} className={btnSecondary}>
                  <RefreshCw className="w-4 h-4" /> Regenerate
                </button>
              )}
              {isAdmin && Number(qrTarget.qr_revoked) !== 1 && (
                <button type="button" onClick={() => handleRevokeQr(qrTarget)} className={btnDanger}>
                  <Ban className="w-4 h-4" /> Revoke
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* 10-Tab Asset Detail Modal */}
      <Modal
        open={!!detailAsset}
        onClose={() => setDetailAsset(null)}
        title={detailAsset?.asset?.name || 'Asset Details'}
        maxWidth="max-w-4xl"
      >
        {detailAsset && (
          <div>
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-4 border-b border-slate-200 dark:border-slate-800">
              {detailTabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDetailTab(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    detailTab === t
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {t.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())}
                </button>
              ))}
            </div>

            {detailTab === 'overview' && (
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                {[
                  ['Asset Code', detailAsset.asset.asset_code],
                  ['QR Token', detailAsset.asset.qr_token],
                  ['Category', detailAsset.asset.category],
                  ['Site', detailAsset.asset.site_name],
                  ['Department', detailAsset.asset.department_name],
                  ['Location', detailAsset.asset.location],
                  ['Manufacturer', detailAsset.asset.manufacturer],
                  ['Model', detailAsset.asset.model],
                  ['Serial Number', detailAsset.asset.serial_number],
                  ['Capacity', detailAsset.asset.capacity],
                  ['AMC Status', detailAsset.asset.amc_status],
                  ['AMC Expiry', formatDate(detailAsset.asset.amc_expiry)],
                  ['Criticality', detailAsset.asset.criticality],
                  ['Status', detailAsset.asset.operational_status],
                ].map(([k, v]) => (
                  <div key={String(k)} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase text-slate-400">{k}</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{v || '—'}</div>
                  </div>
                ))}
              </div>
            )}

            {detailTab !== 'overview' && (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {(detailAsset[detailTab] || []).length === 0 ? (
                  <EmptyState title={`No ${detailTab.replace(/([A-Z])/g, ' $1').toLowerCase()} linked yet`} />
                ) : (
                  (detailAsset[detailTab] || []).map((row: any, idx: number) => (
                    <div key={row.id || idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {row.title || row.template_name || row.permit_number || row.meter_type || row.contract_number || row.token || `Entry #${row.id}`}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatDateTime(row.timestamp || row.scanned_at || row.upload_date || row.reported_at || row.next_due_date || row.end_date)}
                          {row.technician_name || row.scanned_by_name ? ` · ${row.technician_name || row.scanned_by_name}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {row.url && (
                          <button type="button" onClick={() => safeOpenUrl(row.url)} className="text-sky-600 font-semibold hover:underline">
                            Open
                          </button>
                        )}
                        {(row.status || row.severity) && <StatusBadge value={row.status || row.severity} />}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
