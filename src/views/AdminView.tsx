import React, { useEffect, useState } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import { api, formatDateTime, roleLabel } from '../api';
import type { Department, Organization, Site, User } from '../types';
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

export function AdminView({
  orgKey,
  user,
  onOrgsChanged,
}: {
  orgKey: number;
  user: User;
  onOrgsChanged?: () => void;
}) {
  const [subTab, setSubTab] = useState<'users' | 'orgs' | 'sites' | 'audit'>(
    user.role === 'super_admin' ? 'orgs' : 'users'
  );
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [userForm, setUserForm] = useState({ username: '', password: '', name: '', role: 'technician', email: '', phone: '', site_id: '' });
  const [orgForm, setOrgForm] = useState({ name: '', code: '', plan: 'Enterprise', user_limit: '50', site_limit: '10', contact_email: '' });
  const [siteForm, setSiteForm] = useState({ name: '', code: '', city: '', address: '' });

  const isAdmin = ['super_admin', 'admin'].includes(user.role);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, s, d, r] = await Promise.all([
        api.get<Organization[]>('/api/organizations'),
        api.get<Site[]>('/api/sites'),
        api.get<Department[]>('/api/departments'),
        api.get<string[]>('/api/roles'),
      ]);
      setOrgs(o);
      setSites(s);
      setDepartments(d);
      setRoles(r);
      const u = await api.get<User[]>('/api/users').catch(() => []);
      setUsers(u);
      if (isAdmin || user.role === 'auditor') {
        const a = await api.get<any[]>('/api/audit-logs?limit=100').catch(() => []);
        setAuditLogs(a);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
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
      if (subTab === 'users') {
        await api.post('/api/users', { ...userForm, site_id: userForm.site_id ? Number(userForm.site_id) : null });
        setUserForm({ username: '', password: '', name: '', role: 'technician', email: '', phone: '', site_id: '' });
      } else if (subTab === 'orgs') {
        await api.post('/api/organizations', {
          ...orgForm,
          user_limit: Number(orgForm.user_limit),
          site_limit: Number(orgForm.site_limit),
        });
        setOrgForm({ name: '', code: '', plan: 'Enterprise', user_limit: '50', site_limit: '10', contact_email: '' });
        onOrgsChanged?.();
      } else if (subTab === 'sites') {
        await api.post('/api/sites', siteForm);
        setSiteForm({ name: '', code: '', city: '', address: '' });
      }
      setShowAdd(false);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  return (
    <div>
      <PageHeader
        title="Administration & Multi-Client Governance"
        subtitle="Manage client organizations, sites, departments, role-based users, and audit logs"
        actions={
          isAdmin && subTab !== 'audit' && (subTab !== 'orgs' || user.role === 'super_admin') ? (
            <button type="button" onClick={() => setShowAdd(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Add {subTab === 'users' ? 'User' : subTab === 'orgs' ? 'Client Org' : 'Site'}
            </button>
          ) : null
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="flex flex-wrap gap-2 mb-4">
        <button type="button" onClick={() => setSubTab('orgs')} className={subTab === 'orgs' ? btnPrimary : btnSecondary}>
          Clients ({orgs.length})
        </button>
        <button type="button" onClick={() => setSubTab('sites')} className={subTab === 'sites' ? btnPrimary : btnSecondary}>
          Sites ({sites.length}) & Depts ({departments.length})
        </button>
        <button type="button" onClick={() => setSubTab('users')} className={subTab === 'users' ? btnPrimary : btnSecondary}>
          Users & Roles ({users.length})
        </button>
        {(isAdmin || user.role === 'auditor') && (
          <button type="button" onClick={() => setSubTab('audit')} className={subTab === 'audit' ? btnPrimary : btnSecondary}>
            Audit Logs
          </button>
        )}
      </div>

      {loading ? (
        <LoadingState />
      ) : subTab === 'orgs' ? (
        <div className="grid md:grid-cols-2 gap-4">
          {orgs.map((o) => (
            <Card key={o.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">{o.name}</h3>
                  <div className="text-xs font-mono text-slate-500">Code: {o.code} · {o.plan}</div>
                </div>
                <StatusBadge value={o.status} />
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Limits: <strong>{o.user_limit}</strong> users · <strong>{o.site_limit}</strong> sites
              </div>
              <div className="text-xs text-slate-500">
                {o.contact_email || '—'} · Renewal: {o.subscription_expiry || '—'}
              </div>
            </Card>
          ))}
        </div>
      ) : subTab === 'sites' ? (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Site</th><th className="px-4 py-3">Code</th><th className="px-4 py-3">City / Address</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sites.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-semibold">{s.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{s.code}</td>
                  <td className="px-4 py-3 text-xs">{s.city || ''} {s.address || ''}</td>
                  <td className="px-4 py-3"><StatusBadge value={s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      ) : subTab === 'users' ? (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-bold uppercase text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Username</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Site</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-semibold">{u.name}<div className="text-[11px] text-slate-400">{u.email || ''}</div></td>
                  <td className="px-4 py-3 font-mono text-xs">{u.username}</td>
                  <td className="px-4 py-3"><span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400"><ShieldCheck className="w-3.5 h-3.5" /> {roleLabel(u.role)}</span></td>
                  <td className="px-4 py-3 text-xs">{u.site_name || 'All Sites'}</td>
                  <td className="px-4 py-3"><StatusBadge value={u.status || 'active'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      ) : (
        <Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left uppercase text-slate-500">
              <tr><th className="px-4 py-3">Timestamp</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th><th className="px-4 py-3">Details</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                  <td className="px-4 py-2.5 font-semibold">{l.username}</td>
                  <td className="px-4 py-2.5 font-mono font-bold text-sky-600">{l.action}</td>
                  <td className="px-4 py-2.5">{l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-500 max-w-xs truncate">{l.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></Card>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title={`Add ${subTab === 'users' ? 'User' : subTab === 'orgs' ? 'Client Organization' : 'Site'}`}>
        <form onSubmit={handleCreate} className="space-y-3">
          {subTab === 'users' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><Label required>Full Name</Label><input required value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} className={inputCls} /></div>
                <div><Label required>Username</Label><input required value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} className={inputCls} /></div>
                <div><Label required>Password (min 6 chars)</Label><input required minLength={6} type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className={inputCls} /></div>
                <div><Label required>Role</Label>
                  <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} className={inputCls}>
                    {roles.filter((r) => user.role === 'super_admin' || r !== 'super_admin').map((r) => (
                      <option key={r} value={r}>{roleLabel(r)}</option>
                    ))}
                  </select>
                </div>
                <div><Label>Email</Label><input type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className={inputCls} /></div>
                <div><Label>Site</Label>
                  <select value={userForm.site_id} onChange={(e) => setUserForm({ ...userForm, site_id: e.target.value })} className={inputCls}>
                    <option value="">All Sites</option>
                    {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}
          {subTab === 'orgs' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label required>Organization Name</Label><input required value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} className={inputCls} /></div>
              <div><Label required>Org Code</Label><input required value={orgForm.code} onChange={(e) => setOrgForm({ ...orgForm, code: e.target.value })} className={inputCls} /></div>
              <div><Label>Plan</Label><select value={orgForm.plan} onChange={(e) => setOrgForm({ ...orgForm, plan: e.target.value })} className={inputCls}><option>Standard</option><option>Professional</option><option>Enterprise</option></select></div>
              <div><Label>User Limit</Label><input type="number" value={orgForm.user_limit} onChange={(e) => setOrgForm({ ...orgForm, user_limit: e.target.value })} className={inputCls} /></div>
              <div><Label>Site Limit</Label><input type="number" value={orgForm.site_limit} onChange={(e) => setOrgForm({ ...orgForm, site_limit: e.target.value })} className={inputCls} /></div>
              <div className="col-span-2"><Label>Contact Email</Label><input type="email" value={orgForm.contact_email} onChange={(e) => setOrgForm({ ...orgForm, contact_email: e.target.value })} className={inputCls} /></div>
            </div>
          )}
          {subTab === 'sites' && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label required>Site Name</Label><input required value={siteForm.name} onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} className={inputCls} /></div>
              <div><Label required>Site Code</Label><input required value={siteForm.code} onChange={(e) => setSiteForm({ ...siteForm, code: e.target.value })} className={inputCls} /></div>
              <div><Label>City</Label><input value={siteForm.city} onChange={(e) => setSiteForm({ ...siteForm, city: e.target.value })} className={inputCls} /></div>
              <div><Label>Address</Label><input value={siteForm.address} onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })} className={inputCls} /></div>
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
