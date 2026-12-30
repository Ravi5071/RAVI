export type UserRole = 'technician' | 'supervisor' | 'admin' | 'super_admin';

export interface User {
  id: number;
  username: string;
  role: UserRole;
  name: string;
  entrepreneur_code: string;
}

export interface Asset {
  id: number;
  name: string;
  type: string;
  location: string;
  amc_status: 'Under AMC' | 'Non-AMC';
  amc_expiry: string;
  qr_code?: string;
}

export interface ServiceRequest {
  id: number;
  description: string;
  status: 'open' | 'pending' | 'closed';
  raised_by: string;
  assigned_to?: number;
  assigned_name?: string;
  supervisor_id?: number;
  timestamp: string;
  completion_timestamp?: string;
}

export interface ChecklistTemplate {
  id: number;
  name: string;
  category: 'MEP' | 'Fire' | 'HK';
  frequency: string;
  fields: string; // JSON string
}

export interface ChecklistEntry {
  id: number;
  asset_id: number;
  template_id?: number;
  asset_name?: string;
  type: 'MEP' | 'Fire' | 'HK';
  category: string;
  data: string;
  technician_id: number;
  technician_name?: string;
  timestamp: string;
}

export interface Document {
  id: number;
  name: string;
  type: 'SOP' | 'Certificate' | 'AMC';
  url: string;
  uploaded_by: number;
  timestamp: string;
}
