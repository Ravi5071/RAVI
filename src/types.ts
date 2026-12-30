export type Role =
  | 'super_admin'
  | 'admin'
  | 'facility_manager'
  | 'site_manager'
  | 'supervisor'
  | 'engineer'
  | 'technician'
  | 'vendor'
  | 'auditor'
  | 'safety_officer'
  | 'viewer';

export type NavTab =
  | 'dashboard'
  | 'assets'
  | 'asset-hierarchy'
  | 'work-orders'
  | 'pm-plans'
  | 'checklists'
  | 'checklist-config'
  | 'meter-readings'
  | 'logbooks'
  | 'rounds'
  | 'sustainability'
  | 'amc-vendors'
  | 'inventory'
  | 'safety'
  | 'documents'
  | 'reports'
  | 'ai-assistant'
  | 'admin'
  | 'mobile-guide';

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role | string;
  org_id: number;
  site_id?: number | null;
  department_id?: number | null;
  email?: string | null;
  phone?: string | null;
  entrepreneur_code?: string | null;
  status?: string;
  org_name?: string;
  org_code?: string;
  org_plan?: string;
  site_name?: string | null;
  enabled_modules?: string[];
}

export interface Organization {
  id: number;
  name: string;
  code: string;
  plan: string;
  status: string;
  user_limit: number;
  site_limit: number;
  enabled_modules: string[];
  contact_email?: string | null;
  subscription_expiry?: string | null;
  created_at?: string;
}

export interface Site {
  id: number;
  org_id: number;
  name: string;
  code: string;
  address?: string | null;
  city?: string | null;
  status: string;
}

export interface Department {
  id: number;
  org_id: number;
  site_id?: number | null;
  site_name?: string | null;
  name: string;
  building?: string | null;
  floor?: string | null;
}

export interface Asset {
  id: number;
  org_id: number;
  site_id?: number | null;
  site_name?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  name: string;
  asset_code?: string | null;
  category?: string;
  subcategory?: string | null;
  type?: string;
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  capacity?: string | null;
  location?: string | null;
  building?: string | null;
  floor?: string | null;
  installation_date?: string | null;
  warranty_expiry?: string | null;
  amc_status?: string | null;
  amc_vendor?: string | null;
  amc_expiry?: string | null;
  criticality?: string;
  operational_status?: string;
  qr_code?: string | null;
  qr_token?: string | null;
  qr_revoked?: number;
  notes?: string | null;
}

export interface ChecklistField {
  id: string;
  label: string;
  type:
    | 'text'
    | 'number'
    | 'meter'
    | 'yes_no'
    | 'pass_fail'
    | 'ok_not_ok'
    | 'select'
    | 'multi_select'
    | 'rating'
    | 'date'
    | 'time'
    | 'datetime'
    | 'textarea'
    | 'checkbox'
    | 'photo_url'
    | 'signature';
  required?: boolean;
  unit?: string;
  min?: number;
  max?: number;
  options?: string[];
  section?: string;
}

export interface ChecklistTemplate {
  id: number;
  org_id: number;
  name: string;
  category: string;
  frequency: string;
  fields: ChecklistField[];
  version?: number;
  status?: string;
  description?: string | null;
  assigned_asset_id?: number | null;
  asset_name?: string | null;
  assigned_location?: string | null;
  qr_token?: string | null;
  qr_revoked?: number;
}

export interface ChecklistSubmission {
  id: number;
  org_id: number;
  template_id: number;
  template_name?: string;
  template_version?: number;
  asset_id?: number | null;
  asset_name?: string | null;
  type: string;
  category: string;
  data: Record<string, unknown>;
  technician_name?: string;
  reviewer_name?: string;
  status: string;
  has_exceptions: number;
  exception_notes?: string | null;
  signature?: string | null;
  timestamp: string;
}

export interface WorkOrder {
  id: number;
  org_id: number;
  wo_number?: string;
  title?: string;
  description: string;
  category?: string;
  priority?: string;
  status: string;
  raised_by?: string;
  assigned_to?: number | null;
  assigned_to_name?: string | null;
  supervisor_id?: number | null;
  supervisor_name?: string | null;
  asset_id?: number | null;
  asset_name?: string | null;
  asset_location?: string | null;
  site_name?: string | null;
  sla_due_at?: string | null;
  is_overdue?: number;
  root_cause?: string | null;
  corrective_action?: string | null;
  materials_used?: string | null;
  completion_remarks?: string | null;
  pm_plan_id?: number | null;
  timestamp: string;
  completion_timestamp?: string | null;
}

export interface PmPlan {
  id: number;
  org_id: number;
  site_id?: number | null;
  asset_id?: number | null;
  asset_name?: string | null;
  template_id?: number | null;
  template_name?: string | null;
  title: string;
  frequency: string;
  next_due_date: string;
  last_completed_date?: string | null;
  last_generated_for_date?: string | null;
  assigned_to?: number | null;
  assigned_to_name?: string | null;
  priority: string;
  active: number;
  notes?: string | null;
}

export interface DocumentItem {
  id: number;
  org_id: number;
  title: string;
  type: string;
  url: string;
  version?: string;
  expiry_date?: string | null;
  description?: string | null;
  asset_name?: string | null;
  uploaded_by_name?: string | null;
  upload_date: string;
}

export interface DashboardStats {
  org_id: number;
  kpis: {
    totalAssets: number;
    operationalAssets: number;
    openRequests: number;
    overdueWorkOrders: number;
    completedChecklists: number;
    checklistExceptions: number;
    closedWorkOrders: number;
    totalWorkOrders: number;
    activePmPlans: number;
    overduePm: number;
    expiringAmc: number;
    lowStockCount: number;
    openIncidents: number;
    activePermits: number;
    complianceRate: number;
    pmCompletionRate: number;
  };
  charts: {
    woByStatus: Array<{ status: string; count: number }>;
    woByCategory: Array<{ category: string; count: number }>;
    assetByCategory: Array<{ category: string; count: number }>;
    sustainabilityTrend: Array<{
      record_date: string;
      energy_kwh: number;
      solar_kwh: number;
      water_kl: number;
      waste_kg: number;
      diesel_liters: number;
    }>;
    meterSeries: Array<{
      meter_type: string;
      reading: number;
      consumption: number;
      unit: string;
      is_abnormal: number;
      timestamp: string;
    }>;
  };
  sitePerformance: Array<{ id: number; name: string; code: string; assets: number; open_wo: number; checklists: number }>;
  upcomingPm: Array<{ id: number; title: string; frequency: string; next_due_date: string; priority: string; asset_name?: string }>;
  recentActivity: Array<{ id: number; username: string; action: string; entity_type: string; entity_id?: string; details?: string; timestamp: string }>;
}

export interface PredictiveAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  title: string;
  recommendation: string;
}
