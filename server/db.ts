import Database from 'better-sqlite3';
import path from 'path';
import { hashPassword, generateQrToken } from './auth.js';

function ensureColumn(db: Database.Database, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase(dbPath?: string): Database.Database {
  const resolved = dbPath || path.resolve(process.cwd(), 'fmnexus.db');
  const db = new Database(resolved);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Core multi-tenant tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      plan TEXT DEFAULT 'Enterprise',
      status TEXT DEFAULT 'active',
      user_limit INTEGER DEFAULT 50,
      site_limit INTEGER DEFAULT 10,
      enabled_modules TEXT DEFAULT '["dashboard","assets","maintenance","checklists","operations","commercial","safety","reports","ai","admin"]',
      contact_email TEXT,
      subscription_expiry DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      address TEXT,
      city TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      name TEXT NOT NULL,
      building TEXT,
      floor TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id),
      FOREIGN KEY(site_id) REFERENCES sites(id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT,
      role TEXT,
      name TEXT,
      entrepreneur_code TEXT,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      department_id INTEGER,
      email TEXT,
      phone TEXT,
      status TEXT DEFAULT 'active',
      created_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      org_id INTEGER NOT NULL,
      role TEXT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER,
      user_id INTEGER,
      username TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      type TEXT,
      location TEXT,
      amc_status TEXT,
      amc_expiry DATE,
      qr_code TEXT,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      department_id INTEGER,
      asset_code TEXT,
      category TEXT DEFAULT 'MEP',
      subcategory TEXT,
      manufacturer TEXT,
      model TEXT,
      serial_number TEXT,
      capacity TEXT,
      building TEXT,
      floor TEXT,
      installation_date DATE,
      warranty_expiry DATE,
      amc_vendor TEXT,
      criticality TEXT DEFAULT 'medium',
      operational_status TEXT DEFAULT 'operational',
      qr_token TEXT,
      qr_revoked INTEGER DEFAULT 0,
      notes TEXT,
      updated_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS checklist_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE,
      category TEXT,
      frequency TEXT,
      fields TEXT,
      org_id INTEGER DEFAULT 1,
      version INTEGER DEFAULT 1,
      status TEXT DEFAULT 'published',
      description TEXT,
      assigned_asset_id INTEGER,
      assigned_location TEXT,
      qr_token TEXT,
      qr_revoked INTEGER DEFAULT 0,
      updated_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS checklists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER,
      template_id INTEGER,
      type TEXT,
      category TEXT,
      data TEXT,
      technician_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      template_version INTEGER DEFAULT 1,
      status TEXT DEFAULT 'submitted',
      has_exceptions INTEGER DEFAULT 0,
      exception_notes TEXT,
      reviewer_id INTEGER,
      reviewed_at DATETIME,
      signature TEXT,
      idempotency_key TEXT,
      FOREIGN KEY(asset_id) REFERENCES assets(id),
      FOREIGN KEY(template_id) REFERENCES checklist_templates(id),
      FOREIGN KEY(technician_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description TEXT,
      status TEXT DEFAULT 'open',
      raised_by TEXT,
      assigned_to INTEGER,
      supervisor_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      completion_timestamp DATETIME,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      department_id INTEGER,
      asset_id INTEGER,
      wo_number TEXT,
      title TEXT,
      category TEXT DEFAULT 'General',
      priority TEXT DEFAULT 'medium',
      sla_due_at DATETIME,
      started_at DATETIME,
      verified_at DATETIME,
      root_cause TEXT,
      corrective_action TEXT,
      materials_used TEXT,
      completion_remarks TEXT,
      pm_plan_id INTEGER,
      escalated INTEGER DEFAULT 0,
      updated_at DATETIME,
      FOREIGN KEY(assigned_to) REFERENCES users(id),
      FOREIGN KEY(supervisor_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS work_order_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      work_order_id INTEGER NOT NULL,
      org_id INTEGER NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_id INTEGER,
      actor_name TEXT,
      note TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(work_order_id) REFERENCES service_requests(id)
    );

    CREATE TABLE IF NOT EXISTS pm_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      asset_id INTEGER,
      template_id INTEGER,
      title TEXT NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'Monthly',
      next_due_date DATE NOT NULL,
      last_completed_date DATE,
      last_generated_for_date DATE,
      assigned_to INTEGER,
      priority TEXT DEFAULT 'medium',
      trigger_type TEXT DEFAULT 'time',
      meter_threshold REAL,
      active INTEGER DEFAULT 1,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id),
      FOREIGN KEY(asset_id) REFERENCES assets(id),
      FOREIGN KEY(template_id) REFERENCES checklist_templates(id),
      FOREIGN KEY(assigned_to) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS logbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT,
      data TEXT,
      technician_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      asset_id INTEGER,
      shift TEXT DEFAULT 'General',
      status TEXT DEFAULT 'logged',
      FOREIGN KEY(technician_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS meter_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meter_type TEXT,
      reading REAL,
      technician_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      asset_id INTEGER,
      unit TEXT DEFAULT 'kWh',
      previous_reading REAL,
      consumption REAL,
      is_abnormal INTEGER DEFAULT 0,
      remarks TEXT,
      FOREIGN KEY(technician_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      name TEXT NOT NULL,
      round_type TEXT NOT NULL DEFAULT 'rounds',
      location TEXT,
      frequency TEXT DEFAULT 'Daily',
      assigned_to INTEGER,
      qr_token TEXT,
      qr_revoked INTEGER DEFAULT 0,
      items TEXT DEFAULT '[]',
      status TEXT DEFAULT 'active',
      last_score REAL,
      last_completed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS round_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      round_id INTEGER NOT NULL,
      technician_id INTEGER,
      results TEXT NOT NULL DEFAULT '[]',
      score REAL,
      remarks TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(round_id) REFERENCES rounds(id)
    );

    CREATE TABLE IF NOT EXISTS sustainability_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      record_date DATE NOT NULL,
      energy_kwh REAL DEFAULT 0,
      solar_kwh REAL DEFAULT 0,
      water_kl REAL DEFAULT 0,
      waste_kg REAL DEFAULT 0,
      diesel_liters REAL DEFAULT 0,
      notes TEXT,
      recorded_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      service_type TEXT,
      contact_person TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      rating REAL DEFAULT 4.5,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS amc_contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      vendor_id INTEGER,
      asset_id INTEGER,
      contract_number TEXT NOT NULL,
      title TEXT NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      annual_value REAL DEFAULT 0,
      service_frequency TEXT DEFAULT 'Quarterly',
      last_service_date DATE,
      status TEXT DEFAULT 'active',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id),
      FOREIGN KEY(vendor_id) REFERENCES vendors(id),
      FOREIGN KEY(asset_id) REFERENCES assets(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT DEFAULT 'General',
      store_location TEXT DEFAULT 'Main Store',
      unit TEXT DEFAULT 'Nos',
      quantity REAL DEFAULT 0,
      min_stock REAL DEFAULT 5,
      unit_cost REAL DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      tx_type TEXT NOT NULL,
      quantity REAL NOT NULL,
      reference_wo_id INTEGER,
      note TEXT,
      performed_by INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(item_id) REFERENCES inventory_items(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      item_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      estimated_cost REAL DEFAULT 0,
      priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'pending',
      requested_by INTEGER,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS permits_to_work (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      permit_number TEXT NOT NULL,
      permit_type TEXT NOT NULL,
      location TEXT,
      asset_id INTEGER,
      description TEXT,
      risk_level TEXT DEFAULT 'medium',
      valid_from DATETIME,
      valid_to DATETIME,
      status TEXT DEFAULT 'pending',
      requested_by INTEGER,
      approved_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      site_id INTEGER,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'Safety',
      severity TEXT DEFAULT 'medium',
      location TEXT,
      asset_id INTEGER,
      description TEXT,
      immediate_action TEXT,
      status TEXT DEFAULT 'open',
      reported_by INTEGER,
      reported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS training_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      user_id INTEGER,
      employee_name TEXT NOT NULL,
      topic TEXT NOT NULL,
      trainer TEXT,
      training_date DATE NOT NULL,
      expiry_date DATE,
      score REAL,
      status TEXT DEFAULT 'valid',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(org_id) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      type TEXT,
      url TEXT,
      uploaded_by INTEGER,
      upload_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      org_id INTEGER DEFAULT 1,
      site_id INTEGER,
      asset_id INTEGER,
      version TEXT DEFAULT '1.0',
      expiry_date DATE,
      description TEXT,
      FOREIGN KEY(uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS qr_scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      token TEXT,
      scanned_by INTEGER,
      scanned_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Safe additive column migrations for older DBs (no-ops when already present)
  ensureColumn(db, 'users', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'users', 'site_id', 'INTEGER');
  ensureColumn(db, 'users', 'department_id', 'INTEGER');
  ensureColumn(db, 'users', 'email', 'TEXT');
  ensureColumn(db, 'users', 'phone', 'TEXT');
  ensureColumn(db, 'users', 'status', "TEXT DEFAULT 'active'");
  ensureColumn(db, 'users', 'created_at', 'DATETIME');

  ensureColumn(db, 'assets', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'assets', 'site_id', 'INTEGER');
  ensureColumn(db, 'assets', 'department_id', 'INTEGER');
  ensureColumn(db, 'assets', 'asset_code', 'TEXT');
  ensureColumn(db, 'assets', 'category', "TEXT DEFAULT 'MEP'");
  ensureColumn(db, 'assets', 'subcategory', 'TEXT');
  ensureColumn(db, 'assets', 'manufacturer', 'TEXT');
  ensureColumn(db, 'assets', 'model', 'TEXT');
  ensureColumn(db, 'assets', 'serial_number', 'TEXT');
  ensureColumn(db, 'assets', 'capacity', 'TEXT');
  ensureColumn(db, 'assets', 'building', 'TEXT');
  ensureColumn(db, 'assets', 'floor', 'TEXT');
  ensureColumn(db, 'assets', 'installation_date', 'DATE');
  ensureColumn(db, 'assets', 'warranty_expiry', 'DATE');
  ensureColumn(db, 'assets', 'amc_vendor', 'TEXT');
  ensureColumn(db, 'assets', 'criticality', "TEXT DEFAULT 'medium'");
  ensureColumn(db, 'assets', 'operational_status', "TEXT DEFAULT 'operational'");
  ensureColumn(db, 'assets', 'qr_token', 'TEXT');
  ensureColumn(db, 'assets', 'qr_revoked', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'assets', 'notes', 'TEXT');
  ensureColumn(db, 'assets', 'updated_at', 'DATETIME');

  ensureColumn(db, 'checklist_templates', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'checklist_templates', 'version', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'checklist_templates', 'status', "TEXT DEFAULT 'published'");
  ensureColumn(db, 'checklist_templates', 'description', 'TEXT');
  ensureColumn(db, 'checklist_templates', 'assigned_asset_id', 'INTEGER');
  ensureColumn(db, 'checklist_templates', 'assigned_location', 'TEXT');
  ensureColumn(db, 'checklist_templates', 'qr_token', 'TEXT');
  ensureColumn(db, 'checklist_templates', 'qr_revoked', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'checklist_templates', 'updated_at', 'DATETIME');

  ensureColumn(db, 'checklists', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'checklists', 'site_id', 'INTEGER');
  ensureColumn(db, 'checklists', 'template_version', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'checklists', 'status', "TEXT DEFAULT 'submitted'");
  ensureColumn(db, 'checklists', 'has_exceptions', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'checklists', 'exception_notes', 'TEXT');
  ensureColumn(db, 'checklists', 'reviewer_id', 'INTEGER');
  ensureColumn(db, 'checklists', 'reviewed_at', 'DATETIME');
  ensureColumn(db, 'checklists', 'signature', 'TEXT');
  ensureColumn(db, 'checklists', 'idempotency_key', 'TEXT');

  ensureColumn(db, 'service_requests', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'service_requests', 'site_id', 'INTEGER');
  ensureColumn(db, 'service_requests', 'department_id', 'INTEGER');
  ensureColumn(db, 'service_requests', 'asset_id', 'INTEGER');
  ensureColumn(db, 'service_requests', 'wo_number', 'TEXT');
  ensureColumn(db, 'service_requests', 'title', 'TEXT');
  ensureColumn(db, 'service_requests', 'category', "TEXT DEFAULT 'General'");
  ensureColumn(db, 'service_requests', 'priority', "TEXT DEFAULT 'medium'");
  ensureColumn(db, 'service_requests', 'sla_due_at', 'DATETIME');
  ensureColumn(db, 'service_requests', 'started_at', 'DATETIME');
  ensureColumn(db, 'service_requests', 'verified_at', 'DATETIME');
  ensureColumn(db, 'service_requests', 'root_cause', 'TEXT');
  ensureColumn(db, 'service_requests', 'corrective_action', 'TEXT');
  ensureColumn(db, 'service_requests', 'materials_used', 'TEXT');
  ensureColumn(db, 'service_requests', 'completion_remarks', 'TEXT');
  ensureColumn(db, 'service_requests', 'pm_plan_id', 'INTEGER');
  ensureColumn(db, 'service_requests', 'escalated', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'service_requests', 'updated_at', 'DATETIME');

  ensureColumn(db, 'logbooks', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'logbooks', 'site_id', 'INTEGER');
  ensureColumn(db, 'logbooks', 'asset_id', 'INTEGER');
  ensureColumn(db, 'logbooks', 'shift', "TEXT DEFAULT 'General'");
  ensureColumn(db, 'logbooks', 'status', "TEXT DEFAULT 'logged'");

  ensureColumn(db, 'meter_readings', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'meter_readings', 'site_id', 'INTEGER');
  ensureColumn(db, 'meter_readings', 'asset_id', 'INTEGER');
  ensureColumn(db, 'meter_readings', 'unit', "TEXT DEFAULT 'kWh'");
  ensureColumn(db, 'meter_readings', 'previous_reading', 'REAL');
  ensureColumn(db, 'meter_readings', 'consumption', 'REAL');
  ensureColumn(db, 'meter_readings', 'is_abnormal', 'INTEGER DEFAULT 0');
  ensureColumn(db, 'meter_readings', 'remarks', 'TEXT');

  ensureColumn(db, 'documents', 'org_id', 'INTEGER DEFAULT 1');
  ensureColumn(db, 'documents', 'site_id', 'INTEGER');
  ensureColumn(db, 'documents', 'asset_id', 'INTEGER');
  ensureColumn(db, 'documents', 'version', "TEXT DEFAULT '1.0'");
  ensureColumn(db, 'documents', 'expiry_date', 'DATE');
  ensureColumn(db, 'documents', 'description', 'TEXT');

  // Helpful indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_assets_org ON assets(org_id);
    CREATE INDEX IF NOT EXISTS idx_assets_qr ON assets(qr_token);
    CREATE INDEX IF NOT EXISTS idx_wo_org_status ON service_requests(org_id, status);
    CREATE INDEX IF NOT EXISTS idx_checklists_org ON checklists(org_id);
    CREATE INDEX IF NOT EXISTS idx_checklists_idem ON checklists(idempotency_key);
    CREATE INDEX IF NOT EXISTS idx_meter_org_type ON meter_readings(org_id, meter_type);
    CREATE INDEX IF NOT EXISTS idx_pm_org_due ON pm_plans(org_id, next_due_date);
    CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_logs(org_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `);

  // Idempotent seed ONLY when tables are empty (never overwrites existing data)
  const orgCount = (db.prepare(`SELECT COUNT(*) as c FROM organizations`).get() as { c: number }).c;
  if (orgCount === 0) {
    db.prepare(
      `INSERT INTO organizations (name, code, plan, status, user_limit, site_limit, contact_email, subscription_expiry)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`
    ).run('Apex Facility Group', 'E001', 'Enterprise', 100, 20, 'ops@apexfacility.example', '2027-12-31');
    db.prepare(
      `INSERT INTO organizations (name, code, plan, status, user_limit, site_limit, contact_email, subscription_expiry)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`
    ).run('MetroCare Hospitals', 'MC02', 'Professional', 50, 8, 'facilities@metrocare.example', '2027-06-30');
  }

  const userCount = (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c;
  if (userCount === 0) {
    const insertUser = db.prepare(
      `INSERT INTO users (username, password, role, name, entrepreneur_code, org_id, email, status, created_at)
       VALUES (?, ?, ?, ?, 'E001', 1, ?, 'active', CURRENT_TIMESTAMP)`
    );
    insertUser.run('tech', hashPassword('password'), 'technician', 'Arjun Mehta (Technician)', 'tech@apexfacility.example');
    insertUser.run('super', hashPassword('password'), 'supervisor', 'Priya Nair (Supervisor)', 'super@apexfacility.example');
    insertUser.run('admin', hashPassword('password'), 'admin', 'Vikram Rao (Facility Admin)', 'admin@apexfacility.example');
    insertUser.run('sadmin', hashPassword('password'), 'super_admin', 'Ravi Kanuru (Super Admin)', 'sadmin@apexfacility.example');
  } else {
    // Safely upgrade any legacy plaintext passwords to scrypt without changing the secret
    const users = db.prepare(`SELECT id, password FROM users`).all() as Array<{ id: number; password: string }>;
    const upd = db.prepare(`UPDATE users SET password = ? WHERE id = ?`);
    for (const u of users) {
      if (u.password && !u.password.startsWith('scrypt$')) {
        upd.run(hashPassword(u.password), u.id);
      }
    }
  }

  // Ensure QR tokens exist on assets/templates/rounds missing one
  const assetsMissingQr = db.prepare(`SELECT id FROM assets WHERE qr_token IS NULL OR qr_token = ''`).all() as Array<{ id: number }>;
  const updAssetQr = db.prepare(`UPDATE assets SET qr_token = ?, qr_code = COALESCE(qr_code, ?) WHERE id = ?`);
  for (const a of assetsMissingQr) {
    const t = generateQrToken('AST');
    updAssetQr.run(t, t, a.id);
  }

  const tplsMissingQr = db.prepare(`SELECT id FROM checklist_templates WHERE qr_token IS NULL OR qr_token = ''`).all() as Array<{ id: number }>;
  const updTplQr = db.prepare(`UPDATE checklist_templates SET qr_token = ? WHERE id = ?`);
  for (const t of tplsMissingQr) {
    updTplQr.run(generateQrToken('CHK'), t.id);
  }

  return db;
}
