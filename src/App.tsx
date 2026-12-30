import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  ClipboardCheck, 
  AlertCircle, 
  Settings, 
  Users, 
  LogOut, 
  PlusCircle, 
  Search, 
  Filter, 
  FileText, 
  BookOpen, 
  Activity, 
  Download,
  BarChart3,
  QrCode,
  Clock,
  CheckCircle2,
  User as UserIcon,
  Home,
  ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer
} from 'recharts';
import { User, UserRole, Asset, ServiceRequest, ChecklistEntry, Document, ChecklistTemplate } from './types';

// --- Components ---

const Sidebar = ({ role, activeTab, setActiveTab, onLogout }: { 
  role: UserRole, 
  activeTab: string, 
  setActiveTab: (tab: string) => void,
  onLogout: () => void 
}) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['technician', 'supervisor', 'admin', 'super_admin'] },
    { id: 'checklists', label: 'Checklists', icon: ClipboardCheck, roles: ['technician', 'supervisor', 'admin', 'super_admin'] },
    { id: 'logbooks', label: 'Log Books', icon: BookOpen, roles: ['technician', 'supervisor', 'admin', 'super_admin'] },
    { id: 'meter', label: 'Meter Readings', icon: Activity, roles: ['technician', 'supervisor', 'admin', 'super_admin'] },
    { id: 'requests', label: 'Service Requests', icon: AlertCircle, roles: ['technician', 'supervisor', 'admin', 'super_admin'] },
    { id: 'assets', label: 'Assets', icon: Settings, roles: ['admin', 'super_admin'] },
    { id: 'documents', label: 'SOP & Certs', icon: FileText, roles: ['admin', 'super_admin', 'supervisor'] },
    { id: 'templates', label: 'Checklist Config', icon: ClipboardCheck, roles: ['admin', 'super_admin'] },
    { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'super_admin', 'supervisor'] },
    { id: 'users', label: 'User Management', icon: Users, roles: ['super_admin'] },
  ];

  return (
    <div className="w-64 bg-[#151619] text-white h-screen flex flex-col border-r border-white/10">
      <div className="p-6 border-b border-white/10">
        <h1 className="text-xl font-bold tracking-tighter text-emerald-500">FM NEXUS</h1>
        <p className="text-[10px] uppercase tracking-widest opacity-50 mt-1">Facility Operations</p>
      </div>
      <nav className="flex-1 p-4 space-y-2">
        {menuItems.filter(item => item.roles.includes(role)).map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all ${
              activeTab === item.id 
                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <item.icon size={18} />
            <span className="text-sm font-medium">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="p-4 border-t border-white/10">
        <button 
          onClick={onLogout}
          className="w-full flex items-center space-x-3 px-4 py-3 text-gray-400 hover:text-red-400 transition-colors"
        >
          <LogOut size={18} />
          <span className="text-sm font-medium">Logout</span>
        </button>
      </div>
    </div>
  );
};

// --- Views ---

const Dashboard = ({ user }: { user: User }) => {
  const [stats, setStats] = useState({
    pendingRequests: 0,
    activeAssets: 0,
    todayChecklists: 0,
    amcExpirySoon: 0
  });

  const [chartData, setChartData] = useState([
    { name: 'Mon', checklists: 12, requests: 4 },
    { name: 'Tue', checklists: 19, requests: 2 },
    { name: 'Wed', checklists: 15, requests: 8 },
    { name: 'Thu', checklists: 22, requests: 5 },
    { name: 'Fri', checklists: 30, requests: 3 },
    { name: 'Sat', checklists: 10, requests: 1 },
    { name: 'Sun', checklists: 8, requests: 0 },
  ]);

  useEffect(() => {
    // Fetch stats logic here
    setStats({
      pendingRequests: 5,
      activeAssets: 124,
      todayChecklists: 12,
      amcExpirySoon: 3
    });
  }, []);

  return (
    <div className="p-8 space-y-8">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Welcome back, {user.username}</h2>
        <p className="text-gray-500 mt-1">Role: <span className="capitalize">{user.role.replace('_', ' ')}</span> | Code: {user.entrepreneur_code}</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Pending Requests', value: stats.pendingRequests, icon: AlertCircle, color: 'text-amber-500', bg: 'bg-amber-500/10' },
          { label: 'Active Assets', value: stats.activeAssets, icon: Settings, color: 'text-blue-500', bg: 'bg-blue-500/10' },
          { label: 'Today\'s Checklists', value: stats.todayChecklists, icon: ClipboardCheck, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
          { label: 'AMC Expiring Soon', value: stats.amcExpirySoon, icon: Clock, color: 'text-red-500', bg: 'bg-red-500/10' },
        ].map((stat, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={stat.label} 
            className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100"
          >
            <div className={`w-12 h-12 ${stat.bg} ${stat.color} rounded-xl flex items-center justify-center mb-4`}>
              <stat.icon size={24} />
            </div>
            <p className="text-sm font-medium text-gray-500">{stat.label}</p>
            <p className="text-3xl font-bold mt-1">{stat.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold">Activity Performance</h3>
            <select className="text-xs font-bold text-gray-400 bg-gray-50 border-none rounded-lg px-3 py-1">
              <option>Last 7 Days</option>
              <option>Last 30 Days</option>
            </select>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#9ca3af'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#9ca3af'}} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  cursor={{ fill: '#f9fafb' }}
                />
                <Bar dataKey="checklists" fill="#10b981" radius={[4, 4, 0, 0]} barSize={30} />
                <Bar dataKey="requests" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold mb-4 flex items-center space-x-2">
            <Activity size={20} className="text-emerald-500" />
            <span>Recent Activity</span>
          </h3>
          <div className="space-y-4">
            {[
              { user: 'John Doe', action: 'Completed DG Checklist', time: '10 mins ago' },
              { user: 'System', action: 'New Service Request #421', time: '25 mins ago' },
              { user: 'Admin', action: 'Added New Asset: Transformer T2', time: '1 hour ago' },
              { user: 'Mike Ross', action: 'Closed Request #398', time: '2 hours ago' },
            ].map((item, i) => (
              <div key={i} className="flex items-start space-x-4 p-3 hover:bg-gray-50 rounded-lg transition-colors">
                <div className="w-8 h-8 bg-gray-50 rounded-full flex items-center justify-center text-[10px] font-bold text-gray-400">
                  {item.user.split(' ').map(n => n[0]).join('')}
                </div>
                <div>
                  <p className="text-sm font-medium">{item.action}</p>
                  <p className="text-xs text-gray-400">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const ChecklistView = ({ user }: { user: User }) => {
  const [activeCategory, setActiveCategory] = useState('MEP');
  const [showForm, setShowForm] = useState(false);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<ChecklistTemplate | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<number | ''>('');
  const [formData, setFormData] = useState<Record<string, any>>({});

  useEffect(() => {
    fetch('/api/assets').then(res => res.json()).then(setAssets);
    fetch('/api/checklist-templates').then(res => res.json()).then(setTemplates);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate || !selectedAsset) return;

    await fetch('/api/checklists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        asset_id: selectedAsset,
        template_id: selectedTemplate.id,
        type: selectedTemplate.category,
        category: selectedTemplate.name,
        data: formData,
        technician_id: user.id
      })
    });

    setShowForm(false);
    setFormData({});
    alert('Checklist submitted successfully!');
  };

  const filteredTemplates = templates.filter(t => t.category === activeCategory);

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Checklists</h2>
          <p className="text-gray-500">Daily maintenance and safety checks</p>
        </div>
      </div>

      <div className="flex space-x-4 mb-8">
        {['MEP', 'Fire', 'HK'].map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-6 py-2 rounded-full text-sm font-bold transition-all ${
              activeCategory === cat 
                ? 'bg-emerald-500 text-white' 
                : 'bg-white text-gray-500 border border-gray-200 hover:border-emerald-500'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTemplates.map((template, i) => (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05 }}
            key={template.id}
            onClick={() => {
              if (user.role === 'technician') {
                setSelectedTemplate(template);
                setShowForm(true);
              }
            }}
            className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all cursor-pointer group"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="w-10 h-10 bg-gray-50 rounded-lg flex items-center justify-center group-hover:bg-emerald-50 transition-colors">
                <ClipboardCheck size={20} className="text-gray-400 group-hover:text-emerald-500" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{template.frequency}</span>
            </div>
            <h4 className="font-bold text-gray-900">{template.name}</h4>
            <p className="text-xs text-gray-500 mt-1">Click to fill checklist</p>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {showForm && selectedTemplate && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                <h3 className="text-xl font-bold">{selectedTemplate.name} Checklist</h3>
                <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600">×</button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Asset</label>
                  <select 
                    required
                    value={selectedAsset}
                    onChange={(e) => setSelectedAsset(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    <option value="">Select Asset</option>
                    {assets.map(a => (
                      <option key={a.id} value={a.id}>{a.name} ({a.location})</option>
                    ))}
                  </select>
                </div>
                
                <div className="space-y-4">
                  {JSON.parse(selectedTemplate.fields).map((field: any, idx: number) => (
                    <div key={idx}>
                      <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">{field.label}</label>
                      {field.type === 'select' ? (
                        <div className="grid grid-cols-2 gap-2">
                          {field.options.map((opt: string) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setFormData({ ...formData, [field.label]: opt })}
                              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                                formData[field.label] === opt 
                                  ? 'bg-emerald-500 text-white border-emerald-500' 
                                  : 'bg-white text-gray-500 border-gray-200 hover:border-emerald-500'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      ) : field.type === 'number' ? (
                        <input 
                          type="number"
                          required
                          value={formData[field.label] || ''}
                          onChange={(e) => setFormData({ ...formData, [field.label]: e.target.value })}
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="Enter value"
                        />
                      ) : (
                        <textarea 
                          value={formData[field.label] || ''}
                          onChange={(e) => setFormData({ ...formData, [field.label]: e.target.value })}
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          placeholder="Enter notes"
                        />
                      )}
                    </div>
                  ))}
                </div>
                
                <button type="submit" className="w-full bg-emerald-500 text-white py-4 rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20">
                  Submit Checklist
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ServiceRequestsView = ({ user }: { user: User }) => {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [showNewRequest, setShowNewRequest] = useState(false);

  useEffect(() => {
    fetch('/api/service-requests').then(res => res.json()).then(setRequests);
  }, []);

  const updateStatus = async (id: number, status: string) => {
    await fetch(`/api/service-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, supervisor_id: user.id })
    });
    // Refresh
    fetch('/api/service-requests').then(res => res.json()).then(setRequests);
  };

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Service Requests</h2>
          <p className="text-gray-500">Maintenance requests and complaints</p>
        </div>
        <button 
          onClick={() => setShowNewRequest(true)}
          className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
        >
          <PlusCircle size={18} />
          <span>Raise Request</span>
        </button>
      </div>

      <div className="space-y-4">
        {requests.map((req) => (
          <div key={req.id} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                req.status === 'open' ? 'bg-red-50 text-red-500' : 
                req.status === 'pending' ? 'bg-amber-50 text-amber-500' : 
                'bg-emerald-50 text-emerald-500'
              }`}>
                {req.status === 'open' ? <AlertCircle size={24} /> : 
                 req.status === 'pending' ? <Clock size={24} /> : 
                 <CheckCircle2 size={24} />}
              </div>
              <div>
                <h4 className="font-bold text-gray-900">{req.description}</h4>
                <div className="flex items-center space-x-3 mt-1">
                  <span className="text-xs text-gray-400">Raised by: {req.raised_by}</span>
                  <span className="text-xs text-gray-400">•</span>
                  <span className="text-xs text-gray-400">{new Date(req.timestamp).toLocaleString()}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              {user.role === 'supervisor' && req.status !== 'closed' && (
                <>
                  {req.status === 'open' && (
                    <button 
                      onClick={() => updateStatus(req.id, 'pending')}
                      className="px-4 py-2 bg-amber-500 text-white text-xs font-bold rounded-lg hover:bg-amber-600"
                    >
                      Assign
                    </button>
                  )}
                  <button 
                    onClick={() => updateStatus(req.id, 'closed')}
                    className="px-4 py-2 bg-emerald-500 text-white text-xs font-bold rounded-lg hover:bg-emerald-600"
                  >
                    Close
                  </button>
                </>
              )}
              <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${
                req.status === 'open' ? 'bg-red-100 text-red-600' : 
                req.status === 'pending' ? 'bg-amber-100 text-amber-600' : 
                'bg-emerald-100 text-emerald-600'
              }`}>
                {req.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const AssetsView = ({ user }: { user: User }) => {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [showAddAsset, setShowAddAsset] = useState(false);

  useEffect(() => {
    fetch('/api/assets').then(res => res.json()).then(setAssets);
  }, []);

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Asset Management</h2>
          <p className="text-gray-500">Inventory and AMC tracking</p>
        </div>
        <div className="flex space-x-3">
          <button className="bg-white border border-gray-200 text-gray-600 px-4 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-gray-50">
            <Download size={18} />
            <span>Export Reports</span>
          </button>
          <button 
            onClick={() => setShowAddAsset(true)}
            className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
          >
            <PlusCircle size={18} />
            <span>Add Asset</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100">
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Asset Name</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Type</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Location</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">AMC Status</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Expiry</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {assets.map((asset) => (
              <tr key={asset.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-emerald-50 text-emerald-500 rounded-lg flex items-center justify-center">
                      <Settings size={16} />
                    </div>
                    <span className="font-bold text-gray-900">{asset.name}</span>
                  </div>
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">{asset.type}</td>
                <td className="px-6 py-4 text-sm text-gray-500">{asset.location}</td>
                <td className="px-6 py-4">
                  <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest ${
                    asset.amc_status === 'Under AMC' ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {asset.amc_status}
                  </span>
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">{asset.amc_expiry || 'N/A'}</td>
                <td className="px-6 py-4">
                  <button className="text-gray-400 hover:text-emerald-500 transition-colors">
                    <QrCode size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const LogBooksView = ({ user }: { user: User }) => {
  const [logs, setLogs] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState('DG Running');
  const [data, setData] = useState<any>({});

  useEffect(() => {
    fetch('/api/logbooks').then(res => res.json()).then(setLogs);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/logbooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, data, technician_id: user.id })
    });
    setShowForm(false);
    fetch('/api/logbooks').then(res => res.json()).then(setLogs);
  };

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Log Books</h2>
          <p className="text-gray-500">Operational logs for critical equipment</p>
        </div>
        <button 
          onClick={() => setShowForm(true)}
          className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
        >
          <PlusCircle size={18} />
          <span>New Log Entry</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Type</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Details</th>
              <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {logs.map(log => (
              <tr key={log.id}>
                <td className="px-6 py-4">
                  <span className="text-sm font-bold text-gray-900">{log.type}</span>
                </td>
                <td className="px-6 py-4">
                  <div className="text-xs text-gray-500">
                    {Object.entries(JSON.parse(log.data)).map(([k, v]) => `${k}: ${v}`).join(' | ')}
                  </div>
                </td>
                <td className="px-6 py-4 text-xs text-gray-400">
                  {new Date(log.timestamp).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl p-6"
            >
              <h3 className="text-xl font-bold mb-4">New Log Entry</h3>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Log Type</label>
                  <select 
                    value={type} 
                    onChange={e => setType(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm"
                  >
                    <option>DG Running</option>
                    <option>Fire Diesel Engine</option>
                    <option>Water Consumption</option>
                  </select>
                </div>
                {type === 'DG Running' && (
                  <div className="grid grid-cols-2 gap-4">
                    <input placeholder="Start Time" type="time" onChange={e => setData({...data, start: e.target.value})} className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm" />
                    <input placeholder="End Time" type="time" onChange={e => setData({...data, end: e.target.value})} className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm" />
                    <input placeholder="Fuel Consumed (L)" type="number" onChange={e => setData({...data, fuel: e.target.value})} className="col-span-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm" />
                  </div>
                )}
                <button type="submit" className="w-full bg-emerald-500 text-white py-4 rounded-2xl font-bold">Save Log</button>
                <button type="button" onClick={() => setShowForm(false)} className="w-full text-gray-400 text-sm font-bold">Cancel</button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MeterReadingsView = ({ user }: { user: User }) => {
  const [readings, setReadings] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [meterType, setMeterType] = useState('HT Meter');
  const [reading, setReading] = useState('');

  useEffect(() => {
    fetch('/api/meter-readings').then(res => res.json()).then(setReadings);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/meter-readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meter_type: meterType, reading, technician_id: user.id })
    });
    setShowForm(false);
    fetch('/api/meter-readings').then(res => res.json()).then(setReadings);
  };

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Meter Readings</h2>
          <p className="text-gray-500">Track utility consumption</p>
        </div>
        <button 
          onClick={() => setShowForm(true)}
          className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
        >
          <PlusCircle size={18} />
          <span>New Reading</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {['HT Meter', 'Water Meter', 'STP Meter'].map(type => {
          const lastReading = readings.find(r => r.meter_type === type);
          return (
            <div key={type} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-500">
                  <Activity size={20} />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Utility</span>
              </div>
              <h4 className="font-bold text-gray-900">{type}</h4>
              <div className="mt-4">
                <p className="text-3xl font-bold text-emerald-500">{lastReading?.reading || '0'}</p>
                <p className="text-xs text-gray-400 mt-1">Last updated: {lastReading ? new Date(lastReading.timestamp).toLocaleDateString() : 'Never'}</p>
              </div>
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl p-6"
            >
              <h3 className="text-xl font-bold mb-4">New Meter Reading</h3>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Meter Type</label>
                  <select 
                    value={meterType} 
                    onChange={e => setMeterType(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm"
                  >
                    <option>HT Meter</option>
                    <option>Water Meter</option>
                    <option>STP Meter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Reading Value</label>
                  <input 
                    type="number" 
                    required
                    value={reading}
                    onChange={e => setReading(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm"
                    placeholder="Enter current reading"
                  />
                </div>
                <button type="submit" className="w-full bg-emerald-500 text-white py-4 rounded-2xl font-bold">Save Reading</button>
                <button type="button" onClick={() => setShowForm(false)} className="w-full text-gray-400 text-sm font-bold">Cancel</button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const DocumentsView = ({ user }: { user: User }) => {
  const [docs, setDocs] = useState<Document[]>([]);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    fetch('/api/documents').then(res => res.json()).then(setDocs);
  }, []);

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">SOP & Certificates</h2>
          <p className="text-gray-500">Compliance and operational guidelines</p>
        </div>
        {(user.role === 'admin' || user.role === 'super_admin') && (
          <button 
            onClick={() => setShowForm(true)}
            className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
          >
            <PlusCircle size={18} />
            <span>Upload Document</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {docs.map(doc => (
          <div key={doc.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all">
            <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-500 mb-4">
              <FileText size={24} />
            </div>
            <h4 className="font-bold text-gray-900 line-clamp-1">{doc.title}</h4>
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-1">{doc.type}</p>
            <div className="mt-4 flex justify-between items-center">
              <span className="text-xs text-gray-400">{new Date(doc.upload_date!).toLocaleDateString()}</span>
              <button className="text-emerald-500 hover:text-emerald-600">
                <Download size={18} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const ReportsView = () => {
  const [checklists, setChecklists] = useState<any[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    fetch('/api/checklists/all').then(res => res.json()).then(setChecklists);
  }, []);

  const downloadReport = () => {
    const csv = [
      ['ID', 'Asset', 'Type', 'Category', 'Technician', 'Timestamp', 'Data'],
      ...checklists.map(c => [
        c.id, 
        c.asset_name, 
        c.type, 
        c.category, 
        c.technician_name, 
        c.timestamp, 
        JSON.stringify(c.data).replace(/"/g, '""')
      ])
    ].map(e => e.join(",")).join("\n");

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', `FM_Nexus_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Reports & Analytics</h2>
          <p className="text-gray-500">Download and analyze facility data</p>
        </div>
        <button 
          onClick={downloadReport}
          className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
        >
          <Download size={18} />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex items-center space-x-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by asset or technician..." 
              value={filter}
              onChange={e => setFilter(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-12 pr-4 py-3 text-sm"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Asset</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Category</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Technician</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Status</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {checklists.filter(c => 
                c.asset_name.toLowerCase().includes(filter.toLowerCase()) || 
                c.technician_name.toLowerCase().includes(filter.toLowerCase())
              ).map(c => (
                <tr key={c.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-gray-900">{c.asset_name}</p>
                    <p className="text-[10px] text-gray-400 uppercase tracking-widest">{c.type}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{c.category}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{c.technician_name}</td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-bold uppercase tracking-widest">Completed</span>
                  </td>
                  <td className="px-6 py-4 text-xs text-gray-400">{new Date(c.timestamp).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const TemplatesManagementView = () => {
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ChecklistTemplate | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'MEP' | 'Fire' | 'HK'>('MEP');
  const [frequency, setFrequency] = useState('Daily');
  const [fields, setFields] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/checklist-templates').then(res => res.json()).then(setTemplates);
  }, []);

  const addField = () => {
    setFields([...fields, { label: '', type: 'select', options: ['Ok', 'Not Ok'] }]);
  };

  const saveTemplate = async () => {
    const payload = { name, category, frequency, fields };
    const url = editingTemplate ? `/api/checklist-templates/${editingTemplate.id}` : '/api/checklist-templates';
    const method = editingTemplate ? 'PUT' : 'POST';

    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    setShowForm(false);
    fetch('/api/checklist-templates').then(res => res.json()).then(setTemplates);
  };

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Checklist Configuration</h2>
          <p className="text-gray-500">Design and modify checklist forms</p>
        </div>
        <button 
          onClick={() => {
            setEditingTemplate(null);
            setName('');
            setFields([]);
            setShowForm(true);
          }}
          className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
        >
          <PlusCircle size={18} />
          <span>New Template</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {templates.map(t => (
          <div key={t.id} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <h4 className="font-bold text-gray-900">{t.name}</h4>
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500 bg-emerald-50 px-2 py-1 rounded">{t.category}</span>
            </div>
            <p className="text-xs text-gray-500 mb-4">{t.frequency} frequency</p>
            <div className="flex space-x-2">
              <button 
                onClick={() => {
                  setEditingTemplate(t);
                  setName(t.name);
                  setCategory(t.category);
                  setFrequency(t.frequency);
                  setFields(JSON.parse(t.fields));
                  setShowForm(true);
                }}
                className="flex-1 bg-gray-50 text-gray-600 py-2 rounded-lg text-xs font-bold hover:bg-gray-100"
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                <h3 className="text-xl font-bold">{editingTemplate ? 'Edit' : 'New'} Template</h3>
                <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600">×</button>
              </div>
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Name</label>
                    <input value={name} onChange={e => setName(e.target.value)} className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">Category</label>
                    <select value={category} onChange={e => setCategory(e.target.value as any)} className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm">
                      <option value="MEP">MEP</option>
                      <option value="Fire">Fire</option>
                      <option value="HK">HK</option>
                    </select>
                  </div>
                </div>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="block text-xs font-bold uppercase tracking-widest text-gray-400">Fields</label>
                    <button onClick={addField} className="text-emerald-500 text-xs font-bold flex items-center space-x-1">
                      <PlusCircle size={14} />
                      <span>Add Field</span>
                    </button>
                  </div>
                  {fields.map((field, idx) => (
                    <div key={idx} className="p-4 bg-gray-50 rounded-2xl space-y-3">
                      <div className="flex space-x-3">
                        <input 
                          placeholder="Field Label"
                          value={field.label}
                          onChange={e => {
                            const newFields = [...fields];
                            newFields[idx].label = e.target.value;
                            setFields(newFields);
                          }}
                          className="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm"
                        />
                        <select 
                          value={field.type}
                          onChange={e => {
                            const newFields = [...fields];
                            newFields[idx].type = e.target.value;
                            setFields(newFields);
                          }}
                          className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm"
                        >
                          <option value="select">Selection</option>
                          <option value="number">Number</option>
                          <option value="text">Text</option>
                        </select>
                        <button onClick={() => setFields(fields.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-600">×</button>
                      </div>
                      {field.type === 'select' && (
                        <input 
                          placeholder="Options (comma separated)"
                          value={field.options.join(',')}
                          onChange={e => {
                            const newFields = [...fields];
                            newFields[idx].options = e.target.value.split(',').map(s => s.trim());
                            setFields(newFields);
                          }}
                          className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
                
                <button onClick={saveTemplate} className="w-full bg-emerald-500 text-white py-4 rounded-2xl font-bold hover:bg-emerald-600 transition-all">
                  Save Template
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const UserManagementView = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [showAddUser, setShowAddUser] = useState(false);

  useEffect(() => {
    fetch('/api/users').then(res => res.json()).then(setUsers);
  }, []);

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">User Management</h2>
          <p className="text-gray-500">Manage system access and roles</p>
        </div>
        <button 
          onClick={() => setShowAddUser(true)}
          className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-medium flex items-center space-x-2 hover:bg-emerald-600 transition-colors"
        >
          <PlusCircle size={18} />
          <span>Add User</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {users.map((u) => (
          <div key={u.id} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center text-gray-500">
                <UserIcon size={24} />
              </div>
              <div>
                <h4 className="font-bold text-gray-900">{u.name}</h4>
                <p className="text-xs text-gray-400">@{u.username}</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Role</span>
                <span className="font-bold capitalize">{u.role.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">Ent. Code</span>
                <span className="font-bold">{u.entrepreneur_code}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (data.success) {
        setUser(data.user);
      } else {
        setError(data.message);
      }
    } catch (err) {
      setError('Connection error');
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4 font-sans">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-500/10 blur-[120px] rounded-full" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/10 blur-[120px] rounded-full" />
        </div>
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-[32px] shadow-2xl"
        >
          <div className="text-center mb-8">
            <h1 className="text-4xl font-black tracking-tighter text-white mb-2">FM NEXUS</h1>
            <p className="text-gray-400 text-sm">Facility Management Operations</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            {error && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl text-center">
                {error}
              </div>
            )}
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 ml-1">Username</label>
                <input 
                  type="text" 
                  required
                  value={loginForm.username}
                  onChange={(e) => setLoginForm({...loginForm, username: e.target.value})}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  placeholder="Enter username"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 ml-1">Password</label>
                <input 
                  type="password" 
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  placeholder="••••••••"
                />
              </div>
            </div>
            <button 
              type="submit"
              className="w-full bg-emerald-500 text-white py-5 rounded-2xl font-bold text-lg hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 active:scale-[0.98]"
            >
              Sign In
            </button>
          </form>

          <div className="mt-8 pt-8 border-t border-white/5 grid grid-cols-2 gap-4">
            <div className="text-center">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Tech Demo</p>
              <p className="text-xs text-gray-400">tech / password</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Admin Demo</p>
              <p className="text-xs text-gray-400">admin / password</p>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f8f9fa] font-sans text-gray-900">
      <Sidebar 
        role={user.role} 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        onLogout={() => setUser(null)} 
      />
      <main className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'dashboard' && <Dashboard user={user} />}
            {activeTab === 'checklists' && <ChecklistView user={user} />}
            {activeTab === 'logbooks' && <LogBooksView user={user} />}
            {activeTab === 'meter' && <MeterReadingsView user={user} />}
            {activeTab === 'requests' && <ServiceRequestsView user={user} />}
            {activeTab === 'assets' && <AssetsView user={user} />}
            {activeTab === 'documents' && <DocumentsView user={user} />}
            {activeTab === 'templates' && <TemplatesManagementView />}
            {activeTab === 'reports' && <ReportsView />}
            {activeTab === 'users' && <UserManagementView />}
            {/* Other views would be implemented similarly */}
            {!['dashboard', 'checklists', 'logbooks', 'meter', 'requests', 'assets', 'documents', 'templates', 'reports', 'users'].includes(activeTab) && (
              <div className="p-8 text-center mt-20">
                <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                  <Activity size={40} />
                </div>
                <h3 className="text-xl font-bold">Module Under Construction</h3>
                <p className="text-gray-500">This feature is being prepared for the next release.</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
