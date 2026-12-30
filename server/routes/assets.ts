import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  ADMIN_ROLES,
  MANAGER_ROLES,
  ENGINEER_ROLES,
  resolveScopedOrgId,
  hasOrgAccess,
  requireRoles,
  positiveInt,
  generateQrToken,
  safeExternalUrl,
  logAudit,
  type AuthedRequest,
} from '../auth.js';

export function registerAssetRoutes(router: Router, db: Database.Database) {
  router.get('/assets', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { category, site_id, status, search } = req.query as Record<string, string | undefined>;
    const clauses = ['a.org_id = ?'];
    const params: unknown[] = [orgId];

    if (category) {
      clauses.push('(a.category = ? OR a.type = ?)');
      params.push(category, category);
    }
    if (site_id && positiveInt(site_id)) {
      clauses.push('a.site_id = ?');
      params.push(positiveInt(site_id));
    }
    if (status) {
      clauses.push('a.operational_status = ?');
      params.push(status);
    }
    if (search && search.trim()) {
      const like = `%${search.trim()}%`;
      clauses.push('(a.name LIKE ? OR a.asset_code LIKE ? OR a.location LIKE ? OR a.serial_number LIKE ? OR a.qr_token LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT a.*, s.name as site_name, d.name as department_name
         FROM assets a
         LEFT JOIN sites s ON s.id = a.site_id
         LEFT JOIN departments d ON d.id = a.department_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY a.id DESC`
      )
      .all(...params);
    res.json(rows);
  });

  router.get('/assets/hierarchy', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const sites = db.prepare(`SELECT * FROM sites WHERE org_id = ? ORDER BY name ASC`).all(orgId) as Array<Record<string, unknown>>;
    const departments = db.prepare(`SELECT * FROM departments WHERE org_id = ? ORDER BY name ASC`).all(orgId) as Array<Record<string, unknown>>;
    const assets = db
      .prepare(`SELECT id, name, asset_code, category, type, location, building, floor, site_id, department_id, operational_status, criticality, qr_token FROM assets WHERE org_id = ? ORDER BY name ASC`)
      .all(orgId) as Array<Record<string, unknown>>;

    const tree = sites.map((site) => {
      const siteDepts = departments
        .filter((d) => Number(d.site_id) === Number(site.id))
        .map((dept) => ({
          ...dept,
          assets: assets.filter((a) => Number(a.department_id) === Number(dept.id)),
        }));
      const unassignedAssets = assets.filter(
        (a) => Number(a.site_id) === Number(site.id) && !a.department_id
      );
      return { ...site, departments: siteDepts, unassignedAssets };
    });

    const orphanAssets = assets.filter((a) => !a.site_id);
    res.json({ tree, orphanAssets });
  });

  router.get('/assets/:id/details', (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid asset ID' });
    const asset = db
      .prepare(
        `SELECT a.*, s.name as site_name, d.name as department_name
         FROM assets a
         LEFT JOIN sites s ON s.id = a.site_id
         LEFT JOIN departments d ON d.id = a.department_id
         WHERE a.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!asset) return res.status(404).json({ error: 'Asset not found' });
    if (!hasOrgAccess(req, Number(asset.org_id))) return res.status(403).json({ error: 'Access denied' });

    const workOrders = db
      .prepare(`SELECT * FROM service_requests WHERE asset_id = ? ORDER BY id DESC LIMIT 30`)
      .all(id);
    const pmPlans = db
      .prepare(`SELECT * FROM pm_plans WHERE asset_id = ? ORDER BY next_due_date ASC`)
      .all(id);
    const checklists = db
      .prepare(
        `SELECT c.*, t.name as template_name, u.name as technician_name
         FROM checklists c
         LEFT JOIN checklist_templates t ON t.id = c.template_id
         LEFT JOIN users u ON u.id = c.technician_id
         WHERE c.asset_id = ? ORDER BY c.id DESC LIMIT 30`
      )
      .all(id);
    const meterReadings = db
      .prepare(`SELECT * FROM meter_readings WHERE asset_id = ? ORDER BY id DESC LIMIT 20`)
      .all(id);
    const amcContracts = db
      .prepare(
        `SELECT c.*, v.name as vendor_name
         FROM amc_contracts c LEFT JOIN vendors v ON v.id = c.vendor_id
         WHERE c.asset_id = ? ORDER BY c.end_date DESC`
      )
      .all(id);
    const documents = db
      .prepare(`SELECT * FROM documents WHERE asset_id = ? ORDER BY id DESC`)
      .all(id);
    const incidents = db
      .prepare(`SELECT * FROM incidents WHERE asset_id = ? ORDER BY id DESC`)
      .all(id);
    const permits = db
      .prepare(`SELECT * FROM permits_to_work WHERE asset_id = ? ORDER BY id DESC`)
      .all(id);
    const qrScans = db
      .prepare(
        `SELECT q.*, u.name as scanned_by_name
         FROM qr_scans q LEFT JOIN users u ON u.id = q.scanned_by
         WHERE q.entity_type = 'asset' AND q.entity_id = ? ORDER BY q.id DESC LIMIT 20`
      )
      .all(id);

    res.json({
      asset,
      workOrders,
      pmPlans,
      checklists,
      meterReadings,
      amcContracts,
      documents,
      incidents,
      permits,
      qrScans,
    });
  });

  router.post('/assets', requireRoles(...MANAGER_ROLES, 'engineer'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.name || !String(b.name).trim()) {
      return res.status(400).json({ error: 'Asset name is required' });
    }
    const token = generateQrToken('AST');
    const code = b.asset_code ? String(b.asset_code).trim().toUpperCase() : token;
    const info = db
      .prepare(
        `INSERT INTO assets (
          org_id, site_id, department_id, name, asset_code, category, subcategory, type,
          manufacturer, model, serial_number, capacity, location, building, floor,
          installation_date, warranty_expiry, amc_status, amc_vendor, amc_expiry,
          criticality, operational_status, qr_code, qr_token, qr_revoked, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, CURRENT_TIMESTAMP)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        positiveInt(b.department_id),
        String(b.name).trim(),
        code,
        b.category || 'MEP',
        b.subcategory || null,
        b.type || b.category || 'Equipment',
        b.manufacturer || null,
        b.model || null,
        b.serial_number || null,
        b.capacity || null,
        b.location || 'Main Plant',
        b.building || null,
        b.floor || null,
        b.installation_date || null,
        b.warranty_expiry || null,
        b.amc_status || 'Non-AMC',
        b.amc_vendor || null,
        b.amc_expiry || null,
        b.criticality || 'medium',
        b.operational_status || 'operational',
        token,
        token,
        b.notes || null
      );
    logAudit(db, req.authUser, 'ASSET_CREATED', 'asset', info.lastInsertRowid, { name: b.name, code }, orgId);
    res.status(201).json({ id: info.lastInsertRowid, qr_token: token, asset_code: code });
  });

  router.put('/assets/:id', requireRoles(...MANAGER_ROLES, 'engineer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid asset ID' });
    const existing = db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Asset not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    const b = (req.body || {}) as Record<string, unknown>;
    db.prepare(
      `UPDATE assets SET
        site_id = ?, department_id = ?, name = ?, asset_code = ?, category = ?, subcategory = ?, type = ?,
        manufacturer = ?, model = ?, serial_number = ?, capacity = ?, location = ?, building = ?, floor = ?,
        installation_date = ?, warranty_expiry = ?, amc_status = ?, amc_vendor = ?, amc_expiry = ?,
        criticality = ?, operational_status = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(
      b.site_id !== undefined ? positiveInt(b.site_id) : existing.site_id,
      b.department_id !== undefined ? positiveInt(b.department_id) : existing.department_id,
      b.name ?? existing.name,
      b.asset_code ?? existing.asset_code,
      b.category ?? existing.category,
      b.subcategory !== undefined ? b.subcategory : existing.subcategory,
      b.type ?? existing.type,
      b.manufacturer !== undefined ? b.manufacturer : existing.manufacturer,
      b.model !== undefined ? b.model : existing.model,
      b.serial_number !== undefined ? b.serial_number : existing.serial_number,
      b.capacity !== undefined ? b.capacity : existing.capacity,
      b.location ?? existing.location,
      b.building !== undefined ? b.building : existing.building,
      b.floor !== undefined ? b.floor : existing.floor,
      b.installation_date !== undefined ? b.installation_date : existing.installation_date,
      b.warranty_expiry !== undefined ? b.warranty_expiry : existing.warranty_expiry,
      b.amc_status ?? existing.amc_status,
      b.amc_vendor !== undefined ? b.amc_vendor : existing.amc_vendor,
      b.amc_expiry !== undefined ? b.amc_expiry : existing.amc_expiry,
      b.criticality ?? existing.criticality,
      b.operational_status ?? existing.operational_status,
      b.notes !== undefined ? b.notes : existing.notes,
      id
    );
    logAudit(db, req.authUser, 'ASSET_UPDATED', 'asset', id, { name: b.name ?? existing.name }, Number(existing.org_id));
    res.json({ ok: true });
  });

  router.delete('/assets/:id', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid asset ID' });
    const existing = db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Asset not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    db.prepare(`UPDATE assets SET operational_status = 'decommissioned', qr_revoked = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
    logAudit(db, req.authUser, 'ASSET_DECOMMISSIONED', 'asset', id, { name: existing.name }, Number(existing.org_id));
    res.json({ ok: true });
  });

  router.post('/assets/:id/qr/regenerate', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid asset ID' });
    const existing = db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Asset not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    const token = generateQrToken('AST');
    db.prepare(`UPDATE assets SET qr_token = ?, qr_code = ?, qr_revoked = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(token, token, id);
    logAudit(db, req.authUser, 'QR_REGENERATED', 'asset', id, { token }, Number(existing.org_id));
    res.json({ qr_token: token });
  });

  router.post('/assets/:id/qr/revoke', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid asset ID' });
    const existing = db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Asset not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    db.prepare(`UPDATE assets SET qr_revoked = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
    logAudit(db, req.authUser, 'QR_REVOKED', 'asset', id, null, Number(existing.org_id));
    res.json({ ok: true });
  });

  // Unified QR resolution for Assets, Checklist Templates, and Rounds
  router.get('/qr/resolve/:code', requireRoles(...ENGINEER_ROLES, 'safety_officer', 'auditor', 'viewer'), (req: AuthedRequest, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'QR code is required' });
    const user = req.authUser!;
    const scopeClause = user.role === 'super_admin' ? '' : 'AND org_id = ?';
    const scopeArgs = user.role === 'super_admin' ? [] : [user.org_id];

    const asset = db
      .prepare(`SELECT * FROM assets WHERE (qr_token = ? OR qr_code = ? OR asset_code = ?) ${scopeClause} LIMIT 1`)
      .get(code, code, code, ...scopeArgs) as Record<string, unknown> | undefined;
    if (asset) {
      if (Number(asset.qr_revoked) === 1) return res.status(410).json({ error: 'This asset QR code has been revoked' });
      db.prepare(`INSERT INTO qr_scans (org_id, entity_type, entity_id, token, scanned_by) VALUES (?, 'asset', ?, ?, ?)`).run(
        asset.org_id,
        asset.id,
        code,
        user.id
      );
      return res.json({ entity_type: 'asset', entity: asset });
    }

    const template = db
      .prepare(`SELECT * FROM checklist_templates WHERE qr_token = ? ${scopeClause} LIMIT 1`)
      .get(code, ...scopeArgs) as Record<string, unknown> | undefined;
    if (template) {
      if (Number(template.qr_revoked) === 1) return res.status(410).json({ error: 'This checklist QR code has been revoked' });
      db.prepare(`INSERT INTO qr_scans (org_id, entity_type, entity_id, token, scanned_by) VALUES (?, 'checklist_template', ?, ?, ?)`).run(
        template.org_id,
        template.id,
        code,
        user.id
      );
      return res.json({ entity_type: 'checklist_template', entity: template });
    }

    const round = db
      .prepare(`SELECT * FROM rounds WHERE qr_token = ? ${scopeClause} LIMIT 1`)
      .get(code, ...scopeArgs) as Record<string, unknown> | undefined;
    if (round) {
      if (Number(round.qr_revoked) === 1) return res.status(410).json({ error: 'This round QR code has been revoked' });
      db.prepare(`INSERT INTO qr_scans (org_id, entity_type, entity_id, token, scanned_by) VALUES (?, 'round', ?, ?, ?)`).run(
        round.org_id,
        round.id,
        code,
        user.id
      );
      return res.json({ entity_type: 'round', entity: round });
    }

    res.status(404).json({ error: 'No matching Asset, Checklist, or Round found for this QR code' });
  });

  // Documents Library
  router.get('/documents', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT d.*, u.name as uploaded_by_name, a.name as asset_name
         FROM documents d
         LEFT JOIN users u ON u.id = d.uploaded_by
         LEFT JOIN assets a ON a.id = d.asset_id
         WHERE d.org_id = ?
         ORDER BY d.id DESC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/documents', requireRoles(...MANAGER_ROLES, 'safety_officer', 'engineer'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { title, type, url, site_id, asset_id, version, expiry_date, description } = req.body || {};
    if (!title || !url) return res.status(400).json({ error: 'Document title and URL are required' });
    const safeUrl = safeExternalUrl(url);
    if (!safeUrl) return res.status(400).json({ error: 'Invalid document URL. Only http://, https://, or relative / paths are allowed.' });
    const info = db
      .prepare(
        `INSERT INTO documents (org_id, site_id, asset_id, title, type, url, version, expiry_date, description, uploaded_by, upload_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      )
      .run(
        orgId,
        positiveInt(site_id),
        positiveInt(asset_id),
        String(title).trim(),
        type || 'SOP',
        safeUrl,
        version || '1.0',
        expiry_date || null,
        description || null,
        req.authUser!.id
      );
    logAudit(db, req.authUser, 'DOCUMENT_ADDED', 'document', info.lastInsertRowid, { title, type }, orgId);
    res.status(201).json({ id: info.lastInsertRowid, url: safeUrl });
  });

  router.delete('/documents/:id', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid document ID' });
    const existing = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Document not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    db.prepare(`DELETE FROM documents WHERE id = ?`).run(id);
    logAudit(db, req.authUser, 'DOCUMENT_DELETED', 'document', id, { title: existing.title }, Number(existing.org_id));
    res.json({ ok: true });
  });
}
