import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  MANAGER_ROLES,
  ENGINEER_ROLES,
  resolveScopedOrgId,
  hasOrgAccess,
  requireRoles,
  positiveInt,
  nonNegativeNumber,
  safeJsonParse,
  generateQrToken,
  logAudit,
  type AuthedRequest,
} from '../auth.js';

export function registerOperationRoutes(router: Router, db: Database.Database) {
  // ---- Logbooks ----
  router.get('/logbooks', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { type } = req.query as { type?: string };
    const rows = (
      type
        ? db
            .prepare(
              `SELECT l.*, u.name as technician_name, a.name as asset_name
               FROM logbooks l LEFT JOIN users u ON u.id = l.technician_id LEFT JOIN assets a ON a.id = l.asset_id
               WHERE l.org_id = ? AND l.type = ? ORDER BY l.id DESC LIMIT 150`
            )
            .all(orgId, type)
        : db
            .prepare(
              `SELECT l.*, u.name as technician_name, a.name as asset_name
               FROM logbooks l LEFT JOIN users u ON u.id = l.technician_id LEFT JOIN assets a ON a.id = l.asset_id
               WHERE l.org_id = ? ORDER BY l.id DESC LIMIT 150`
            )
            .all(orgId)
    ) as Array<Record<string, unknown>>;

    res.json(
      rows.map((r) => ({
        ...r,
        data: safeJsonParse<Record<string, unknown>>(r.data, {}),
      }))
    );
  });

  router.post('/logbooks', requireRoles(...ENGINEER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { type, data, site_id, asset_id, shift } = req.body || {};
    if (!type || !data || typeof data !== 'object') {
      return res.status(400).json({ error: 'Logbook type and structured entry data are required' });
    }
    const info = db
      .prepare(
        `INSERT INTO logbooks (org_id, site_id, asset_id, type, shift, data, technician_id, status, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'logged', CURRENT_TIMESTAMP)`
      )
      .run(orgId, positiveInt(site_id), positiveInt(asset_id), String(type).trim(), shift || 'General', JSON.stringify(data), req.authUser!.id);
    logAudit(db, req.authUser, 'LOGBOOK_ENTRY', 'logbook', info.lastInsertRowid, { type, shift }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  // ---- Meter Readings ----
  router.get('/meter-readings', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { meter_type } = req.query as { meter_type?: string };
    const rows = meter_type
      ? db
          .prepare(
            `SELECT m.*, u.name as technician_name, a.name as asset_name
             FROM meter_readings m LEFT JOIN users u ON u.id = m.technician_id LEFT JOIN assets a ON a.id = m.asset_id
             WHERE m.org_id = ? AND m.meter_type = ? ORDER BY m.id DESC LIMIT 200`
          )
          .all(orgId, meter_type)
      : db
          .prepare(
            `SELECT m.*, u.name as technician_name, a.name as asset_name
             FROM meter_readings m LEFT JOIN users u ON u.id = m.technician_id LEFT JOIN assets a ON a.id = m.asset_id
             WHERE m.org_id = ? ORDER BY m.id DESC LIMIT 200`
          )
          .all(orgId);
    res.json(rows);
  });

  router.post('/meter-readings', requireRoles(...ENGINEER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { meter_type, reading, unit, site_id, asset_id, remarks } = req.body || {};
    const val = nonNegativeNumber(reading);
    if (!meter_type || val === null) {
      return res.status(400).json({ error: 'Meter type and non-negative numeric reading are required' });
    }
    const prev = db
      .prepare(`SELECT reading, consumption FROM meter_readings WHERE org_id = ? AND meter_type = ? ORDER BY id DESC LIMIT 1`)
      .get(orgId, String(meter_type).trim()) as { reading: number; consumption: number | null } | undefined;

    const avgRow = db
      .prepare(`SELECT AVG(consumption) as avg_c FROM meter_readings WHERE org_id = ? AND meter_type = ? AND consumption > 0`)
      .get(orgId, String(meter_type).trim()) as { avg_c: number | null };

    const previousReading = prev ? Number(prev.reading) : null;
    const consumption = previousReading !== null ? Math.max(0, Number((val - previousReading).toFixed(2))) : 0;
    let isAbnormal = 0;
    if (previousReading !== null && val < previousReading) {
      isAbnormal = 1; // rollback/reset anomaly
    } else if (avgRow?.avg_c && consumption > avgRow.avg_c * 2.2) {
      isAbnormal = 1; // spike anomaly
    }

    const info = db
      .prepare(
        `INSERT INTO meter_readings (org_id, site_id, asset_id, meter_type, reading, unit, previous_reading, consumption, is_abnormal, remarks, technician_id, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      )
      .run(
        orgId,
        positiveInt(site_id),
        positiveInt(asset_id),
        String(meter_type).trim(),
        val,
        unit || 'kWh',
        previousReading,
        consumption,
        isAbnormal,
        remarks || null,
        req.authUser!.id
      );
    logAudit(db, req.authUser, isAbnormal ? 'METER_ABNORMAL' : 'METER_RECORDED', 'meter_reading', info.lastInsertRowid, { meter_type, val, consumption }, orgId);
    res.status(201).json({ id: info.lastInsertRowid, previous_reading: previousReading, consumption, is_abnormal: isAbnormal === 1 });
  });

  // ---- Rounds Management ----
  router.get('/rounds', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT r.*, u.name as assigned_to_name, s.name as site_name
         FROM rounds r LEFT JOIN users u ON u.id = r.assigned_to LEFT JOIN sites s ON s.id = r.site_id
         WHERE r.org_id = ? ORDER BY r.id ASC`
      )
      .all(orgId) as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        ...r,
        items: safeJsonParse<string[]>(r.items, []),
      }))
    );
  });

  router.post('/rounds', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { name, round_type, location, frequency, assigned_to, site_id, items } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Round name is required' });
    const token = generateQrToken('RND');
    const itemsArr = Array.isArray(items) ? items : typeof items === 'string' ? items.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const info = db
      .prepare(
        `INSERT INTO rounds (org_id, site_id, name, round_type, location, frequency, assigned_to, qr_token, qr_revoked, items, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'active')`
      )
      .run(orgId, positiveInt(site_id), String(name).trim(), round_type || 'rounds', location || null, frequency || 'Daily', positiveInt(assigned_to), token, JSON.stringify(itemsArr));
    logAudit(db, req.authUser, 'ROUND_CREATED', 'round', info.lastInsertRowid, { name }, orgId);
    res.status(201).json({ id: info.lastInsertRowid, qr_token: token });
  });

  router.post('/rounds/:id/complete', requireRoles(...ENGINEER_ROLES, 'safety_officer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid round ID' });
    const round = db.prepare(`SELECT * FROM rounds WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!round || !hasOrgAccess(req, Number(round.org_id))) return res.status(404).json({ error: 'Round not found' });
    const { results, remarks } = req.body || {};
    const list = Array.isArray(results) ? results : [];
    const passed = list.filter((r: any) => String(r.status).toLowerCase() === 'ok' || r.status === true || r.status === 'pass').length;
    const score = list.length > 0 ? Math.round((passed / list.length) * 100) : 100;
    const info = db
      .prepare(
        `INSERT INTO round_logs (org_id, round_id, technician_id, results, score, remarks, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      )
      .run(Number(round.org_id), id, req.authUser!.id, JSON.stringify(list), score, remarks || null);
    db.prepare(`UPDATE rounds SET last_score = ?, last_completed_at = CURRENT_TIMESTAMP WHERE id = ?`).run(score, id);
    logAudit(db, req.authUser, 'ROUND_COMPLETED', 'round', id, { score }, Number(round.org_id));
    res.status(201).json({ id: info.lastInsertRowid, score });
  });

  router.get('/round-logs', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT rl.*, r.name as round_name, u.name as technician_name
         FROM round_logs rl LEFT JOIN rounds r ON r.id = rl.round_id LEFT JOIN users u ON u.id = rl.technician_id
         WHERE rl.org_id = ? ORDER BY rl.id DESC LIMIT 100`
      )
      .all(orgId) as Array<Record<string, unknown>>;
    res.json(rows.map((r) => ({ ...r, results: safeJsonParse(r.results, []) })));
  });

  // ---- Sustainability ----
  router.get('/sustainability', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(`SELECT * FROM sustainability_records WHERE org_id = ? ORDER BY record_date DESC LIMIT 90`)
      .all(orgId);
    res.json(rows);
  });

  router.post('/sustainability', requireRoles(...ENGINEER_ROLES), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    const recordDate = String(b.record_date || new Date().toISOString().slice(0, 10));
    const info = db
      .prepare(
        `INSERT INTO sustainability_records (org_id, site_id, record_date, energy_kwh, solar_kwh, water_kl, waste_kg, diesel_liters, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        recordDate,
        nonNegativeNumber(b.energy_kwh) ?? 0,
        nonNegativeNumber(b.solar_kwh) ?? 0,
        nonNegativeNumber(b.water_kl) ?? 0,
        nonNegativeNumber(b.waste_kg) ?? 0,
        nonNegativeNumber(b.diesel_liters) ?? 0,
        b.notes || null,
        req.authUser!.id
      );
    logAudit(db, req.authUser, 'SUSTAINABILITY_LOGGED', 'sustainability', info.lastInsertRowid, { recordDate }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });
}
