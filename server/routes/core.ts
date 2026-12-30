import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  ALL_ROLES,
  ADMIN_ROLES,
  MANAGER_ROLES,
  hashPassword,
  verifyPassword,
  createSession,
  revokeSession,
  sanitizeUser,
  safeJsonParse,
  resolveScopedOrgId,
  hasOrgAccess,
  requireRoles,
  positiveInt,
  logAudit,
  type AuthedRequest,
} from '../auth.js';

export function registerPublicCoreRoutes(app: Router, db: Database.Database) {
  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'FM Nexus API', timestamp: new Date().toISOString() });
  });

  app.post('/login', (req, res) => {
    const { username, password } = (req.body || {}) as { username?: string; password?: string };
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';
    if (!cleanUser || !cleanPass) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const row = db
      .prepare(
        `SELECT u.*, o.name as org_name, o.code as org_code, o.plan as org_plan, o.enabled_modules, o.status as org_status
         FROM users u
         LEFT JOIN organizations o ON o.id = u.org_id
         WHERE lower(u.username) = lower(?)`
      )
      .get(cleanUser) as Record<string, unknown> | undefined;

    if (!row || !verifyPassword(cleanPass, String(row.password || ''))) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    if (row.status && row.status !== 'active') {
      return res.status(403).json({ error: 'This user account is inactive' });
    }
    if (row.org_status && row.org_status !== 'active' && row.role !== 'super_admin') {
      return res.status(403).json({ error: 'Organization subscription is inactive' });
    }

    // Opportunistically upgrade legacy plaintext password hash
    if (row.password && !String(row.password).startsWith('scrypt$')) {
      db.prepare(`UPDATE users SET password = ? WHERE id = ?`).run(hashPassword(cleanPass), row.id);
    }

    const user = sanitizeUser(row);
    const { token, expiresAt } = createSession(db, { id: user.id, org_id: user.org_id, role: user.role });
    logAudit(db, user, 'LOGIN', 'session', user.id, { username: user.username });
    res.json({ token, expiresAt, user });
  });
}

export function registerProtectedCoreRoutes(router: Router, db: Database.Database) {
  router.post('/logout', (req: AuthedRequest, res) => {
    if (req.sessionTokenHash) revokeSession(db, req.sessionTokenHash);
    logAudit(db, req.authUser, 'LOGOUT', 'session', req.authUser?.id);
    res.json({ ok: true });
  });

  router.get('/me', (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  router.post('/change-password', (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { currentPassword, newPassword } = (req.body || {}) as { currentPassword?: string; newPassword?: string };
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Current password and a new password (min 6 characters) are required' });
    }
    const row = db.prepare(`SELECT id, password FROM users WHERE id = ?`).get(user.id) as
      | { id: number; password: string }
      | undefined;
    if (!row || !verifyPassword(currentPassword, row.password)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    db.prepare(`UPDATE users SET password = ? WHERE id = ?`).run(hashPassword(newPassword), user.id);
    logAudit(db, user, 'PASSWORD_CHANGED', 'user', user.id);
    res.json({ ok: true });
  });

  // Live Dashboard Stats & Analytics
  router.get('/dashboard/stats', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const totalAssets = (db.prepare(`SELECT COUNT(*) as c FROM assets WHERE org_id = ?`).get(orgId) as { c: number }).c;
    const operationalAssets = (
      db.prepare(`SELECT COUNT(*) as c FROM assets WHERE org_id = ? AND operational_status = 'operational'`).get(orgId) as { c: number }
    ).c;
    const openRequests = (
      db.prepare(`SELECT COUNT(*) as c FROM service_requests WHERE org_id = ? AND status IN ('open','assigned','in_progress','pending','on_hold','completed')`).get(orgId) as { c: number }
    ).c;
    const overdueWorkOrders = (
      db.prepare(
        `SELECT COUNT(*) as c FROM service_requests
         WHERE org_id = ? AND status NOT IN ('closed','verified','cancelled')
           AND sla_due_at IS NOT NULL AND datetime(sla_due_at) < datetime('now')`
      ).get(orgId) as { c: number }
    ).c;
    const completedChecklists = (
      db.prepare(`SELECT COUNT(*) as c FROM checklists WHERE org_id = ?`).get(orgId) as { c: number }
    ).c;
    const checklistExceptions = (
      db.prepare(`SELECT COUNT(*) as c FROM checklists WHERE org_id = ? AND has_exceptions = 1`).get(orgId) as { c: number }
    ).c;
    const closedWo = (
      db.prepare(`SELECT COUNT(*) as c FROM service_requests WHERE org_id = ? AND status IN ('closed','verified','completed')`).get(orgId) as { c: number }
    ).c;
    const totalWo = (db.prepare(`SELECT COUNT(*) as c FROM service_requests WHERE org_id = ?`).get(orgId) as { c: number }).c;
    const activePmPlans = (
      db.prepare(`SELECT COUNT(*) as c FROM pm_plans WHERE org_id = ? AND active = 1`).get(orgId) as { c: number }
    ).c;
    const overduePm = (
      db.prepare(`SELECT COUNT(*) as c FROM pm_plans WHERE org_id = ? AND active = 1 AND date(next_due_date) < date('now')`).get(orgId) as { c: number }
    ).c;
    const expiringAmc = (
      db.prepare(
        `SELECT COUNT(*) as c FROM amc_contracts
         WHERE org_id = ? AND status = 'active' AND date(end_date) <= date('now', '+45 day')`
      ).get(orgId) as { c: number }
    ).c;
    const lowStockCount = (
      db.prepare(`SELECT COUNT(*) as c FROM inventory_items WHERE org_id = ? AND quantity <= min_stock`).get(orgId) as { c: number }
    ).c;
    const openIncidents = (
      db.prepare(`SELECT COUNT(*) as c FROM incidents WHERE org_id = ? AND status NOT IN ('closed','resolved')`).get(orgId) as { c: number }
    ).c;
    const activePermits = (
      db.prepare(`SELECT COUNT(*) as c FROM permits_to_work WHERE org_id = ? AND status IN ('approved','active','pending')`).get(orgId) as { c: number }
    ).c;

    const woByStatus = db
      .prepare(`SELECT status, COUNT(*) as count FROM service_requests WHERE org_id = ? GROUP BY status`)
      .all(orgId) as Array<{ status: string; count: number }>;

    const woByCategory = db
      .prepare(`SELECT COALESCE(category, 'General') as category, COUNT(*) as count FROM service_requests WHERE org_id = ? GROUP BY category`)
      .all(orgId) as Array<{ category: string; count: number }>;

    const assetByCategory = db
      .prepare(`SELECT COALESCE(category, type, 'MEP') as category, COUNT(*) as count FROM assets WHERE org_id = ? GROUP BY COALESCE(category, type, 'MEP')`)
      .all(orgId) as Array<{ category: string; count: number }>;

    const sitePerformance = db
      .prepare(
        `SELECT s.id, s.name, s.code,
                (SELECT COUNT(*) FROM assets a WHERE a.site_id = s.id) as assets,
                (SELECT COUNT(*) FROM service_requests w WHERE w.site_id = s.id AND w.status NOT IN ('closed','verified','cancelled')) as open_wo,
                (SELECT COUNT(*) FROM checklists c WHERE c.site_id = s.id) as checklists
         FROM sites s WHERE s.org_id = ? ORDER BY s.id ASC`
      )
      .all(orgId);

    const recentActivity = db
      .prepare(
        `SELECT id, username, action, entity_type, entity_id, details, timestamp
         FROM audit_logs WHERE org_id = ? ORDER BY id DESC LIMIT 12`
      )
      .all(orgId);

    const sustainabilityTrend = db
      .prepare(
        `SELECT record_date, energy_kwh, solar_kwh, water_kl, waste_kg, diesel_liters
         FROM sustainability_records WHERE org_id = ? ORDER BY record_date ASC LIMIT 14`
      )
      .all(orgId);

    const meterSeries = db
      .prepare(
        `SELECT meter_type, reading, consumption, unit, is_abnormal, timestamp
         FROM meter_readings WHERE org_id = ? ORDER BY id DESC LIMIT 16`
      )
      .all(orgId)
      .reverse();

    const upcomingPm = db
      .prepare(
        `SELECT p.id, p.title, p.frequency, p.next_due_date, p.priority, a.name as asset_name
         FROM pm_plans p LEFT JOIN assets a ON a.id = p.asset_id
         WHERE p.org_id = ? AND p.active = 1
         ORDER BY date(p.next_due_date) ASC LIMIT 6`
      )
      .all(orgId);

    const complianceRate =
      completedChecklists > 0
        ? Math.round(((completedChecklists - checklistExceptions) / completedChecklists) * 100)
        : 100;
    const pmCompletionRate = activePmPlans > 0 ? Math.round(((activePmPlans - overduePm) / activePmPlans) * 100) : 100;

    res.json({
      org_id: orgId,
      kpis: {
        totalAssets,
        operationalAssets,
        openRequests,
        overdueWorkOrders,
        completedChecklists,
        checklistExceptions,
        closedWorkOrders: closedWo,
        totalWorkOrders: totalWo,
        activePmPlans,
        overduePm,
        expiringAmc,
        lowStockCount,
        openIncidents,
        activePermits,
        complianceRate,
        pmCompletionRate,
      },
      charts: {
        woByStatus,
        woByCategory,
        assetByCategory,
        sustainabilityTrend,
        meterSeries,
      },
      sitePerformance,
      upcomingPm,
      recentActivity,
    });
  });

  // Organizations (Multi-tenant SaaS)
  router.get('/organizations', (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const rows =
      user.role === 'super_admin'
        ? (db.prepare(`SELECT * FROM organizations ORDER BY id ASC`).all() as Array<Record<string, unknown>>)
        : (db.prepare(`SELECT * FROM organizations WHERE id = ?`).all(user.org_id) as Array<Record<string, unknown>>);
    res.json(
      rows.map((r) => ({
        ...r,
        enabled_modules: safeJsonParse<string[]>(r.enabled_modules, []),
      }))
    );
  });

  router.post('/organizations', requireRoles('super_admin'), (req: AuthedRequest, res) => {
    const { name, code, plan, user_limit, site_limit, contact_email, subscription_expiry, enabled_modules } = req.body || {};
    if (!name || !code) return res.status(400).json({ error: 'Organization name and code are required' });
    const modulesJson = JSON.stringify(
      Array.isArray(enabled_modules)
        ? enabled_modules
        : ['dashboard', 'assets', 'maintenance', 'checklists', 'operations', 'commercial', 'safety', 'reports', 'ai', 'admin']
    );
    try {
      const info = db
        .prepare(
          `INSERT INTO organizations (name, code, plan, status, user_limit, site_limit, contact_email, subscription_expiry, enabled_modules)
           VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)`
        )
        .run(
          String(name).trim(),
          String(code).trim().toUpperCase(),
          plan || 'Standard',
          positiveInt(user_limit) || 25,
          positiveInt(site_limit) || 5,
          contact_email || null,
          subscription_expiry || null,
          modulesJson
        );
      logAudit(db, req.authUser, 'ORG_CREATED', 'organization', info.lastInsertRowid, { name, code }, Number(info.lastInsertRowid));
      res.status(201).json({ id: info.lastInsertRowid });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error creating organization';
      if (msg.includes('UNIQUE')) return res.status(409).json({ error: 'Organization code already exists' });
      res.status(500).json({ error: 'Failed to create organization' });
    }
  });

  router.put('/organizations/:id', requireRoles('super_admin'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid organization ID' });
    const existing = db.prepare(`SELECT * FROM organizations WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Organization not found' });
    const { name, plan, status, user_limit, site_limit, contact_email, subscription_expiry, enabled_modules } = req.body || {};
    db.prepare(
      `UPDATE organizations SET name = ?, plan = ?, status = ?, user_limit = ?, site_limit = ?, contact_email = ?, subscription_expiry = ?, enabled_modules = ? WHERE id = ?`
    ).run(
      name ?? existing.name,
      plan ?? existing.plan,
      status ?? existing.status,
      positiveInt(user_limit) ?? existing.user_limit,
      positiveInt(site_limit) ?? existing.site_limit,
      contact_email !== undefined ? contact_email : existing.contact_email,
      subscription_expiry !== undefined ? subscription_expiry : existing.subscription_expiry,
      Array.isArray(enabled_modules) ? JSON.stringify(enabled_modules) : existing.enabled_modules,
      id
    );
    logAudit(db, req.authUser, 'ORG_UPDATED', 'organization', id, { plan, status }, id);
    res.json({ ok: true });
  });

  // Sites & Departments
  router.get('/sites', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db.prepare(`SELECT * FROM sites WHERE org_id = ? ORDER BY id ASC`).all(orgId);
    res.json(rows);
  });

  router.post('/sites', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { name, code, address, city } = req.body || {};
    if (!name || !code) return res.status(400).json({ error: 'Site name and code are required' });
    const info = db
      .prepare(`INSERT INTO sites (org_id, name, code, address, city, status) VALUES (?, ?, ?, ?, ?, 'active')`)
      .run(orgId, String(name).trim(), String(code).trim().toUpperCase(), address || null, city || null);
    logAudit(db, req.authUser, 'SITE_CREATED', 'site', info.lastInsertRowid, { name, code }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/sites/:id', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid site ID' });
    const existing = db.prepare(`SELECT * FROM sites WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Site not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    const { name, code, address, city, status } = req.body || {};
    db.prepare(`UPDATE sites SET name = ?, code = ?, address = ?, city = ?, status = ? WHERE id = ?`).run(
      name ?? existing.name,
      code ?? existing.code,
      address !== undefined ? address : existing.address,
      city !== undefined ? city : existing.city,
      status ?? existing.status,
      id
    );
    logAudit(db, req.authUser, 'SITE_UPDATED', 'site', id, { name, status }, Number(existing.org_id));
    res.json({ ok: true });
  });

  router.get('/departments', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT d.*, s.name as site_name FROM departments d LEFT JOIN sites s ON s.id = d.site_id WHERE d.org_id = ? ORDER BY d.id ASC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/departments', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { name, site_id, building, floor } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Department name is required' });
    const info = db
      .prepare(`INSERT INTO departments (org_id, site_id, name, building, floor) VALUES (?, ?, ?, ?, ?)`)
      .run(orgId, positiveInt(site_id), String(name).trim(), building || null, floor || null);
    logAudit(db, req.authUser, 'DEPT_CREATED', 'department', info.lastInsertRowid, { name }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  // Users & Roles
  router.get('/roles', (_req, res) => {
    res.json(ALL_ROLES);
  });

  router.get('/users', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.name, u.entrepreneur_code, u.org_id, u.site_id, u.department_id,
                u.email, u.phone, u.status, u.created_at, s.name as site_name, o.name as org_name
         FROM users u
         LEFT JOIN sites s ON s.id = u.site_id
         LEFT JOIN organizations o ON o.id = u.org_id
         WHERE u.org_id = ?
         ORDER BY u.id ASC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/users', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { username, password, role, name, email, phone, site_id, department_id, entrepreneur_code } = req.body || {};
    if (!username || !password || !name || !role) {
      return res.status(400).json({ error: 'Username, password, name, and role are required' });
    }
    if (!ALL_ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (role === 'super_admin' && req.authUser?.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only super_admin can create another super_admin' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const orgRow = db.prepare(`SELECT code FROM organizations WHERE id = ?`).get(orgId) as { code: string } | undefined;
    try {
      const info = db
        .prepare(
          `INSERT INTO users (username, password, role, name, entrepreneur_code, org_id, site_id, department_id, email, phone, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', CURRENT_TIMESTAMP)`
        )
        .run(
          String(username).trim().toLowerCase(),
          hashPassword(String(password)),
          role,
          String(name).trim(),
          entrepreneur_code || orgRow?.code || 'E001',
          orgId,
          positiveInt(site_id),
          positiveInt(department_id),
          email || null,
          phone || null
        );
      logAudit(db, req.authUser, 'USER_CREATED', 'user', info.lastInsertRowid, { username, role }, orgId);
      res.status(201).json({ id: info.lastInsertRowid });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) return res.status(409).json({ error: 'Username already exists' });
      res.status(500).json({ error: 'Failed to create user' });
    }
  });

  router.put('/users/:id', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid user ID' });
    const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'User not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    const { name, role, email, phone, site_id, department_id, status, password } = req.body || {};
    if (role && !ALL_ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (role === 'super_admin' && req.authUser?.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only super_admin can assign super_admin role' });
    }
    const nextPassword =
      typeof password === 'string' && password.length >= 6 ? hashPassword(password) : String(existing.password || '');
    db.prepare(
      `UPDATE users SET name = ?, role = ?, email = ?, phone = ?, site_id = ?, department_id = ?, status = ?, password = ? WHERE id = ?`
    ).run(
      name ?? existing.name,
      role ?? existing.role,
      email !== undefined ? email : existing.email,
      phone !== undefined ? phone : existing.phone,
      site_id !== undefined ? positiveInt(site_id) : existing.site_id,
      department_id !== undefined ? positiveInt(department_id) : existing.department_id,
      status ?? existing.status,
      nextPassword,
      id
    );
    logAudit(db, req.authUser, 'USER_UPDATED', 'user', id, { role, status }, Number(existing.org_id));
    res.json({ ok: true });
  });

  // Audit Logs
  router.get('/audit-logs', requireRoles(...ADMIN_ROLES, 'auditor'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const limit = Math.min(positiveInt(req.query.limit) || 100, 500);
    const rows = db
      .prepare(`SELECT * FROM audit_logs WHERE org_id = ? ORDER BY id DESC LIMIT ?`)
      .all(orgId, limit);
    res.json(rows);
  });
}
