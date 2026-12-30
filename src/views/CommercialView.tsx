import React, { useEffect, useState } from 'react';
import { Plus, ArrowDownUp } from 'lucide-react';
import { api } from '../api';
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

export function CommercialView({
  orgKey,
  section,
}: {
  orgKey: number;
  section: 'amc-vendors' | 'inventory';
}) {
  const [vendors, setVendors] = useState<any[]>([]);
  const [amcs, setAmcs] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [prs, setPrs] = useState<any[]>([]);
  const [subTab, setSubTab] = useState<'primary' | 'secondary'>('primary');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [vendorForm, setVendorForm] = useState({ name: '', service_type: 'HVAC', contact_person: '', phone: '', email: '' });
  const [amcForm, setAmcForm] = useState({ contract_number: '', title: '', vendor_id: '', start_date: '', end_date: '', annual_value: '', service_frequency: 'Quarterly' });
  const [invForm, setInvForm] = useState({ sku: '', name: '', category: 'Spare Parts', unit: 'Nos', quantity: '10', min_stock: '5', unit_cost: '0' });
  const [prForm, setPrForm] = useState({ item_name: '', quantity: '1', estimated_cost: '0', priority: 'medium', notes: '' });

  const [txTarget, setTxTarget] = useState<any | null>(null);
  const [txForm, setTxForm] = useState({ tx_type: 'out', quantity: '1', note: '' });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      if (section === 'amc-vendors') {
        const [v, a] = await Promise.all([api.get<any[]>('/api/vendors'), api.get<any[]>('/api/amc-contracts')]);
        setVendors(v);
        setAmcs(a);
      } else {
        const [i, p] = await Promise.all([api.get<any[]>('/api/inventory'), api.get<any[]>('/api/purchase-requests')]);
        setInventory(i);
        setPrs(p);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load commercial data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSubTab('primary');
    load();
  }, [orgKey, section]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (section === 'amc-vendors') {
        if (subTab === 'primary') {
          await api.post('/api/amc-contracts', {
            ...amcForm,
            vendor_id: amcForm.vendor_id ? Number(amcForm.vendor_id) : null,
            annual_value: Number(amcForm.annual_value || 0),
          });
        } else {
          await api.post('/api/vendors', vendorForm);
        }
      } else {
        if (subTab === 'primary') {
          await api.post('/api/inventory', {
            ...invForm,
            quantity: Number(invForm.quantity),
            min_stock: Number(invForm.min_stock),
            unit_cost: Number(invForm.unit_cost),
          });
        } else {
          await api.post('/api/purchase-requests', {
            ...prForm,
            quantity: Number(prForm.quantity),
            estimated_cost: Number(prForm.estimated_cost),
          });
        }
      }
      setShowAdd(false);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleStockTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txTarget) return;
    setError(null);
    try {
      await api.post(`/api/inventory/${txTarget.id}/transaction`, {
        tx_type: txForm.tx_type,
        quantity: Number(txForm.quantity),
        note: txForm.note,
      });
      setTxTarget(null);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Transaction failed');
    }
  };

  return (
    <div>
      <PageHeader
        title={section === 'amc-vendors' ? 'AMC Contracts & Vendors' : 'Inventory & Purchase Requests'}
        subtitle={
          section === 'amc-vendors'
            ? 'Track service contracts, expiry countdowns, and OEM vendor contacts'
            : 'Spare parts stock levels with atomic stock-in/out ledger and purchase requisitions'
        }
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => setSubTab('primary')} className={subTab === 'primary' ? btnPrimary : btnSecondary}>
              {section === 'amc-vendors' ? 'AMC Contracts' : 'Inventory Stock'}
            </button>
            <button type="button" onClick={() => setSubTab('secondary')} className={subTab === 'secondary' ? btnPrimary : btnSecondary}>
              {section === 'amc-vendors' ? 'Vendors' : 'Purchase Requests'}
            </button>
            <button type="button" onClick={() => setShowAdd(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : section === 'amc-vendors' && subTab === 'primary' ? (
        amcs.length === 0 ? <Card><EmptyState title="No AMC contracts" /></Card> : (
          <Card className="overflow-hidden"><div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
                <tr><th className="px-4 py-3">Contract</th><th className="px-4 py-3">Vendor</th><th className="px-4 py-3">Expiry</th><th className="px-4 py-3 text-right">Value</th><th className="px-4 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {amcs.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3"><div className="font-semibold">{c.title}</div><div className="text-[11px] font-mono text-slate-500">{c.contract_number}</div></td>
                    <td className="px-4 py-3 text-xs">{c.vendor_name || '—'}</td>
                    <td className="px-4 py-3 text-xs font-mono">{c.end_date} <span className={`ml-1 ${c.days_remaining <= 30 ? 'text-rose-600 font-bold' : 'text-slate-400'}`}>({c.days_remaining}d)</span></td>
                    <td className="px-4 py-3 text-right text-xs font-mono">{Number(c.annual_value || 0).toLocaleString()}</td>
                    <td className="px-4 py-3"><StatusBadge value={c.days_remaining < 0 ? 'expired' : c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div></Card>
        )
      ) : section === 'amc-vendors' ? (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Vendor</th><th className="px-4 py-3">Service</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Rating</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3 font-semibold">{v.name}</td>
                  <td className="px-4 py-3 text-xs">{v.service_type}</td>
                  <td className="px-4 py-3 text-xs">{v.contact_person || '—'}<div className="text-[11px] text-slate-400">{v.phone || v.email}</div></td>
                  <td className="px-4 py-3 text-xs font-bold">{v.rating} ★</td>
                  <td className="px-4 py-3"><StatusBadge value={v.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      ) : subTab === 'primary' ? (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">SKU / Part</th><th className="px-4 py-3">Store</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Min</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Stock Tx</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {inventory.map((it) => (
                <tr key={it.id}>
                  <td className="px-4 py-3"><div className="font-semibold">{it.name}</div><div className="text-[11px] font-mono text-slate-500">{it.sku}</div></td>
                  <td className="px-4 py-3 text-xs">{it.store_location}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-xs">{it.quantity} {it.unit}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-400">{it.min_stock}</td>
                  <td className="px-4 py-3"><StatusBadge value={it.is_low_stock ? 'critical' : 'healthy'} /></td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => { setTxTarget(it); setTxForm({ tx_type: 'out', quantity: '1', note: '' }); }} className="text-xs font-semibold text-sky-600 hover:underline inline-flex items-center gap-1">
                      <ArrowDownUp className="w-3.5 h-3.5" /> Issue / Restock
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      ) : prs.length === 0 ? <Card><EmptyState title="No purchase requests yet" /></Card> : (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Item</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Est. Cost</th><th className="px-4 py-3">Priority</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {prs.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold">{p.item_name}</td>
                  <td className="px-4 py-3 text-right text-xs">{p.quantity}</td>
                  <td className="px-4 py-3 text-right text-xs font-mono">{p.estimated_cost}</td>
                  <td className="px-4 py-3"><StatusBadge value={p.priority} /></td>
                  <td className="px-4 py-3"><StatusBadge value={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Record">
        <form onSubmit={handleSave} className="space-y-3">
          {section === 'amc-vendors' && subTab === 'primary' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Contract #</Label><input required value={amcForm.contract_number} onChange={(e) => setAmcForm({ ...amcForm, contract_number: e.target.value })} className={inputCls} /></div>
                <div><Label required>Vendor</Label><select value={amcForm.vendor_id} onChange={(e) => setAmcForm({ ...amcForm, vendor_id: e.target.value })} className={inputCls}><option value="">—</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
              </div>
              <div><Label required>Title</Label><input required value={amcForm.title} onChange={(e) => setAmcForm({ ...amcForm, title: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Start Date</Label><input required type="date" value={amcForm.start_date} onChange={(e) => setAmcForm({ ...amcForm, start_date: e.target.value })} className={inputCls} /></div>
                <div><Label required>End Date</Label><input required type="date" value={amcForm.end_date} onChange={(e) => setAmcForm({ ...amcForm, end_date: e.target.value })} className={inputCls} /></div>
              </div>
              <div><Label>Annual Value</Label><input type="number" step="any" value={amcForm.annual_value} onChange={(e) => setAmcForm({ ...amcForm, annual_value: e.target.value })} className={inputCls} /></div>
            </>
          )}
          {section === 'amc-vendors' && subTab === 'secondary' && (
            <>
              <div><Label required>Vendor Name</Label><input required value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Service Type</Label><input value={vendorForm.service_type} onChange={(e) => setVendorForm({ ...vendorForm, service_type: e.target.value })} className={inputCls} /></div>
                <div><Label>Contact Person</Label><input value={vendorForm.contact_person} onChange={(e) => setVendorForm({ ...vendorForm, contact_person: e.target.value })} className={inputCls} /></div>
                <div><Label>Phone</Label><input value={vendorForm.phone} onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} className={inputCls} /></div>
                <div><Label>Email</Label><input type="email" value={vendorForm.email} onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })} className={inputCls} /></div>
              </div>
            </>
          )}
          {section === 'inventory' && subTab === 'primary' && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label required>SKU</Label><input required value={invForm.sku} onChange={(e) => setInvForm({ ...invForm, sku: e.target.value })} className={inputCls} /></div>
              <div><Label required>Part Name</Label><input required value={invForm.name} onChange={(e) => setInvForm({ ...invForm, name: e.target.value })} className={inputCls} /></div>
              <div><Label>Initial Qty</Label><input type="number" step="any" value={invForm.quantity} onChange={(e) => setInvForm({ ...invForm, quantity: e.target.value })} className={inputCls} /></div>
              <div><Label>Min Stock</Label><input type="number" step="any" value={invForm.min_stock} onChange={(e) => setInvForm({ ...invForm, min_stock: e.target.value })} className={inputCls} /></div>
              <div><Label>Unit</Label><input value={invForm.unit} onChange={(e) => setInvForm({ ...invForm, unit: e.target.value })} className={inputCls} /></div>
              <div><Label>Unit Cost</Label><input type="number" step="any" value={invForm.unit_cost} onChange={(e) => setInvForm({ ...invForm, unit_cost: e.target.value })} className={inputCls} /></div>
            </div>
          )}
          {section === 'inventory' && subTab === 'secondary' && (
            <>
              <div><Label required>Item Name</Label><input required value={prForm.item_name} onChange={(e) => setPrForm({ ...prForm, item_name: e.target.value })} className={inputCls} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Quantity</Label><input required type="number" min="1" value={prForm.quantity} onChange={(e) => setPrForm({ ...prForm, quantity: e.target.value })} className={inputCls} /></div>
                <div><Label>Est. Cost</Label><input type="number" step="any" value={prForm.estimated_cost} onChange={(e) => setPrForm({ ...prForm, estimated_cost: e.target.value })} className={inputCls} /></div>
              </div>
              <div><Label>Notes</Label><textarea rows={2} value={prForm.notes} onChange={(e) => setPrForm({ ...prForm, notes: e.target.value })} className={inputCls} /></div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!txTarget} onClose={() => setTxTarget(null)} title={`Stock Transaction — ${txTarget?.name || ''}`} maxWidth="max-w-sm">
        <form onSubmit={handleStockTx} className="space-y-3">
          <div className="text-xs text-slate-500">Current Stock: <strong>{txTarget?.quantity} {txTarget?.unit}</strong></div>
          <div>
            <Label>Transaction Type</Label>
            <select value={txForm.tx_type} onChange={(e) => setTxForm({ ...txForm, tx_type: e.target.value })} className={inputCls}>
              <option value="out">Issue / Stock Out</option>
              <option value="in">Restock / Stock In</option>
              <option value="adjust">Set Exact Count</option>
            </select>
          </div>
          <div><Label required>Quantity</Label><input required type="number" step="any" min="0.01" value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })} className={inputCls} /></div>
          <div><Label>Note</Label><input value={txForm.note} onChange={(e) => setTxForm({ ...txForm, note: e.target.value })} className={inputCls} placeholder="WO reference or PO #" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxTarget(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Confirm</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
