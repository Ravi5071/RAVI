import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  ADMIN_ROLES,
  MANAGER_ROLES,
  ENGINEER_ROLES,
  SAFETY_ROLES,
  resolveScopedOrgId,
  hasOrgAccess,
  requireRoles,
  positiveInt,
  nonNegativeNumber,
  logAudit,
  type AuthedRequest,
} from '../auth.js';

export function registerCommercialSafetyRoutes(router: Router, db: Database.Database) {
  // ---- Vendors ----
  router.get('/vendors', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db.prepare(`SELECT * FROM vendors WHERE org_id = ? ORDER BY name ASC`).all(orgId);
    res.json(rows);
  });

  router.post('/vendors', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.name) return res.status(400).json({ error: 'Vendor name is required' });
    const info = db
      .prepare(
        `INSERT INTO vendors (org_id, name, service_type, contact_person, phone, email, address, rating, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
      )
      .run(
        orgId,
        String(b.name).trim(),
        b.service_type || 'General',
        b.contact_person || null,
        b.phone || null,
        b.email || null,
        b.address || null,
        nonNegativeNumber(b.rating) ?? 4.5
      );
    logAudit(db, req.authUser, 'VENDOR_CREATED', 'vendor', info.lastInsertRowid, { name: b.name }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  // ---- AMC Contracts ----
  router.get('/amc-contracts', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT c.*, v.name as vendor_name, a.name as asset_name,
                CAST(julianday(c.end_date) - julianday('now') AS INTEGER) as days_remaining
         FROM amc_contracts c
         LEFT JOIN vendors v ON v.id = c.vendor_id
         LEFT JOIN assets a ON a.id = c.asset_id
         WHERE c.org_id = ?
         ORDER BY date(c.end_date) ASC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/amc-contracts', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.title || !b.contract_number || !b.start_date || !b.end_date) {
      return res.status(400).json({ error: 'Contract number, title, start date, and end date are required' });
    }
    const info = db
      .prepare(
        `INSERT INTO amc_contracts (org_id, site_id, vendor_id, asset_id, contract_number, title, start_date, end_date, annual_value, service_frequency, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        positiveInt(b.vendor_id),
        positiveInt(b.asset_id),
        String(b.contract_number).trim(),
        String(b.title).trim(),
        String(b.start_date),
        String(b.end_date),
        nonNegativeNumber(b.annual_value) ?? 0,
        b.service_frequency || 'Quarterly',
        b.notes || null
      );
    logAudit(db, req.authUser, 'AMC_CREATED', 'amc_contract', info.lastInsertRowid, { title: b.title }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  // ---- Inventory ----
  router.get('/inventory', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT i.*, CASE WHEN i.quantity <= i.min_stock THEN 1 ELSE 0 END as is_low_stock
         FROM inventory_items i
         WHERE i.org_id = ?
         ORDER BY i.name ASC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/inventory', requireRoles(...MANAGER_ROLES, 'engineer'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.sku || !b.name) return res.status(400).json({ error: 'SKU and item name are required' });
    const info = db
      .prepare(
        `INSERT INTO inventory_items (org_id, site_id, sku, name, category, store_location, unit, quantity, min_stock, unit_cost, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        String(b.sku).trim().toUpperCase(),
        String(b.name).trim(),
        b.category || 'Spare Parts',
        b.store_location || 'Main Store',
        b.unit || 'Nos',
        nonNegativeNumber(b.quantity) ?? 0,
        nonNegativeNumber(b.min_stock) ?? 5,
        nonNegativeNumber(b.unit_cost) ?? 0
      );
    logAudit(db, req.authUser, 'INVENTORY_ADDED', 'inventory_item', info.lastInsertRowid, { sku: b.sku, name: b.name }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.post('/inventory/:id/transaction', requireRoles(...ENGINEER_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid inventory item ID' });
    const { tx_type, quantity, reference_wo_id, note } = req.body || {};
    const qty = Number(quantity);
    if (!['in', 'out', 'adjust'].includes(tx_type) || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Valid tx_type (in|out|adjust) and positive quantity are required' });
    }

    const tx = db.transaction(() => {
      const item = db.prepare(`SELECT * FROM inventory_items WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
      if (!item) return { status: 404, error: 'Inventory item not found' } as const;
      if (!hasOrgAccess(req, Number(item.org_id))) return { status: 403, error: 'Access denied' } as const;

      const currentQty = Number(item.quantity || 0);
      let nextQty = currentQty;
      if (tx_type === 'in') nextQty = currentQty + qty;
      else if (tx_type === 'out') {
        if (qty > currentQty) {
          return { status: 400, error: `Insufficient stock. Available: ${currentQty}, requested: ${qty}` } as const;
        }
        nextQty = currentQty - qty;
      } else {
        nextQty = qty;
      }

      db.prepare(`UPDATE inventory_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(nextQty, id);
      db.prepare(
        `INSERT INTO inventory_transactions (org_id, item_id, tx_type, quantity, reference_wo_id, note, performed_by, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      ).run(Number(item.org_id), id, tx_type, qty, positiveInt(reference_wo_id), note || null, req.authUser!.id);
      return { status: 200, nextQty, orgId: Number(item.org_id) } as const;
    });

    const result = tx();
    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }
    logAudit(db, req.authUser, `INVENTORY_${String(tx_type).toUpperCase()}`, 'inventory_item', id, { qty, nextQty: result.nextQty }, result.orgId);
    res.json({ ok: true, quantity: result.nextQty });
  });

  router.get('/inventory/transactions', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT t.*, i.name as item_name, i.sku, u.name as performed_by_name
         FROM inventory_transactions t
         LEFT JOIN inventory_items i ON i.id = t.item_id
         LEFT JOIN users u ON u.id = t.performed_by
         WHERE t.org_id = ?
         ORDER BY t.id DESC LIMIT 100`
      )
      .all(orgId);
    res.json(rows);
  });

  // ---- Purchase Requests ----
  router.get('/purchase-requests', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT p.*, u.name as requested_by_name
         FROM purchase_requests p LEFT JOIN users u ON u.id = p.requested_by
         WHERE p.org_id = ? ORDER BY p.id DESC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/purchase-requests', requireRoles(...ENGINEER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    const qty = Number(b.quantity);
    if (!b.item_name || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Item name and positive quantity are required' });
    }
    const info = db
      .prepare(
        `INSERT INTO purchase_requests (org_id, site_id, item_name, quantity, estimated_cost, priority, status, requested_by, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(orgId, positiveInt(b.site_id), String(b.item_name).trim(), qty, nonNegativeNumber(b.estimated_cost) ?? 0, b.priority || 'medium', req.authUser!.id, b.notes || null);
    logAudit(db, req.authUser, 'PR_CREATED', 'purchase_request', info.lastInsertRowid, { item_name: b.item_name }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/purchase-requests/:id', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid purchase request ID' });
    const existing = db.prepare(`SELECT * FROM purchase_requests WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing || !hasOrgAccess(req, Number(existing.org_id))) return res.status(404).json({ error: 'Purchase request not found' });
    const { status } = req.body || {};
    if (!['pending', 'approved', 'ordered', 'received', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    db.prepare(`UPDATE purchase_requests SET status = ? WHERE id = ?`).run(status, id);
    res.json({ ok: true });
  });

  // ---- Safety: Permit to Work ----
  router.get('/permits', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT p.*, r.name as requested_by_name, a.name as approved_by_name, ast.name as asset_name
         FROM permits_to_work p
         LEFT JOIN users r ON r.id = p.requested_by
         LEFT JOIN users a ON a.id = p.approved_by
         LEFT JOIN assets ast ON ast.id = p.asset_id
         WHERE p.org_id = ? ORDER BY p.id DESC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/permits', requireRoles(...SAFETY_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.permit_type || !b.description) {
      return res.status(400).json({ error: 'Permit type and work description are required' });
    }
    const count = (db.prepare(`SELECT COUNT(*) as c FROM permits_to_work WHERE org_id = ?`).get(orgId) as { c: number }).c;
    const permitNumber = `PTW-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const info = db
      .prepare(
        `INSERT INTO permits_to_work (org_id, site_id, permit_number, permit_type, location, asset_id, description, risk_level, valid_from, valid_to, status, requested_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        permitNumber,
        String(b.permit_type).trim(),
        b.location || null,
        positiveInt(b.asset_id),
        String(b.description).trim(),
        b.risk_level || 'medium',
        b.valid_from || new Date().toISOString(),
        b.valid_to || null,
        req.authUser!.id
      );
    logAudit(db, req.authUser, 'PTW_CREATED', 'permit', info.lastInsertRowid, { permitNumber, type: b.permit_type }, orgId);
    res.status(201).json({ id: info.lastInsertRowid, permit_number: permitNumber });
  });

  router.put('/permits/:id', requireRoles(...MANAGER_ROLES, 'safety_officer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid permit ID' });
    const existing = db.prepare(`SELECT * FROM permits_to_work WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing || !hasOrgAccess(req, Number(existing.org_id))) return res.status(404).json({ error: 'Permit not found' });
    const { status } = req.body || {};
    if (!['pending', 'approved', 'active', 'closed', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid permit status' });
    }
    const approverId = status === 'approved' || status === 'active' ? req.authUser!.id : existing.approved_by;
    db.prepare(`UPDATE permits_to_work SET status = ?, approved_by = ? WHERE id = ?`).run(status, approverId, id);
    logAudit(db, req.authUser, `PTW_${status.toUpperCase()}`, 'permit', id, null, Number(existing.org_id));
    res.json({ ok: true });
  });

  // ---- Safety: Incidents ----
  router.get('/incidents', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT i.*, u.name as reported_by_name, a.name as asset_name
         FROM incidents i LEFT JOIN users u ON u.id = i.reported_by LEFT JOIN assets a ON a.id = i.asset_id
         WHERE i.org_id = ? ORDER BY i.id DESC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/incidents', requireRoles(...SAFETY_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.title || !b.description) return res.status(400).json({ error: 'Incident title and description are required' });
    const info = db
      .prepare(
        `INSERT INTO incidents (org_id, site_id, title, category, severity, location, asset_id, description, immediate_action, status, reported_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        String(b.title).trim(),
        b.category || 'Safety',
        b.severity || 'medium',
        b.location || null,
        positiveInt(b.asset_id),
        String(b.description).trim(),
        b.immediate_action || null,
        req.authUser!.id
      );
    logAudit(db, req.authUser, 'INCIDENT_REPORTED', 'incident', info.lastInsertRowid, { title: b.title, severity: b.severity }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/incidents/:id', requireRoles(...MANAGER_ROLES, 'safety_officer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid incident ID' });
    const existing = db.prepare(`SELECT * FROM incidents WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing || !hasOrgAccess(req, Number(existing.org_id))) return res.status(404).json({ error: 'Incident not found' });
    const { status, immediate_action } = req.body || {};
    db.prepare(`UPDATE incidents SET status = ?, immediate_action = COALESCE(?, immediate_action) WHERE id = ?`).run(
      status || existing.status,
      immediate_action || null,
      id
    );
    res.json({ ok: true });
  });

  // ---- Safety: Training Records ----
  router.get('/training', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db.prepare(`SELECT * FROM training_records WHERE org_id = ? ORDER BY training_date DESC`).all(orgId);
    res.json(rows);
  });

  router.post('/training', requireRoles(...ADMIN_ROLES, 'facility_manager', 'safety_officer', 'supervisor'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.employee_name || !b.topic || !b.training_date) {
      return res.status(400).json({ error: 'Employee name, topic, and training date are required' });
    }
    const info = db
      .prepare(
        `INSERT INTO training_records (org_id, user_id, employee_name, topic, trainer, training_date, expiry_date, score, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'valid')`
      )
      .run(
        orgId,
        positiveInt(b.user_id),
        String(b.employee_name).trim(),
        String(b.topic).trim(),
        b.trainer || null,
        String(b.training_date),
        b.expiry_date || null,
        nonNegativeNumber(b.score)
      );
    logAudit(db, req.authUser, 'TRAINING_RECORDED', 'training', info.lastInsertRowid, { employee_name: b.employee_name, topic: b.topic }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });
}
