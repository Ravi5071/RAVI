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
  safeJsonParse,
  generateQrToken,
  logAudit,
  type AuthedRequest,
} from '../auth.js';

interface ChecklistField {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  unit?: string;
  min?: number;
  max?: number;
  options?: string[];
  section?: string;
}

const VALID_WO_TRANSITIONS: Record<string, string[]> = {
  open: ['assigned', 'in_progress', 'on_hold', 'pending', 'completed', 'cancelled'],
  assigned: ['in_progress', 'on_hold', 'pending', 'completed', 'cancelled'],
  in_progress: ['on_hold', 'pending', 'completed', 'cancelled'],
  on_hold: ['in_progress', 'assigned', 'cancelled'],
  pending: ['in_progress', 'completed', 'closed', 'cancelled'],
  completed: ['verified', 'closed', 'in_progress'],
  verified: ['closed'],
  closed: [],
  cancelled: [],
};

function addFrequencyDate(baseDate: string, frequency: string): string {
  const d = new Date(baseDate || Date.now());
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const f = frequency.toLowerCase();
  if (f.includes('daily')) d.setDate(d.getDate() + 1);
  else if (f.includes('weekly')) d.setDate(d.getDate() + 7);
  else if (f.includes('bi-week') || f.includes('fortnight')) d.setDate(d.getDate() + 14);
  else if (f.includes('quarter')) d.setMonth(d.getMonth() + 3);
  else if (f.includes('semi') || f.includes('half')) d.setMonth(d.getMonth() + 6);
  else if (f.includes('annual') || f.includes('year')) d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function generateWoNumber(db: Database.Database, orgId: number): string {
  const count = (db.prepare(`SELECT COUNT(*) as c FROM service_requests WHERE org_id = ?`).get(orgId) as { c: number }).c;
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  return `WO-${ym}-${String(count + 1).padStart(4, '0')}`;
}

export function registerMaintenanceRoutes(router: Router, db: Database.Database) {
  // ---- Checklist Templates ----
  router.get('/checklist-templates', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { category, include_archived } = req.query as Record<string, string | undefined>;
    const clauses = ['t.org_id = ?'];
    const params: unknown[] = [orgId];
    if (category) {
      clauses.push('t.category = ?');
      params.push(category);
    }
    if (include_archived !== 'true') {
      clauses.push(`COALESCE(t.status, 'published') != 'archived'`);
    }
    const rows = db
      .prepare(
        `SELECT t.*, a.name as asset_name
         FROM checklist_templates t
         LEFT JOIN assets a ON a.id = t.assigned_asset_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY t.id ASC`
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json(
      rows.map((r) => ({
        ...r,
        fields: safeJsonParse<ChecklistField[]>(r.fields, []),
      }))
    );
  });

  router.post('/checklist-templates', requireRoles(...ADMIN_ROLES, 'facility_manager'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { name, category, frequency, fields, description, assigned_asset_id, assigned_location, status } = req.body || {};
    if (!name || !category || !Array.isArray(fields) || fields.length === 0) {
      return res.status(400).json({ error: 'Name, category, and at least one field are required' });
    }
    const token = generateQrToken('CHK');
    try {
      const info = db
        .prepare(
          `INSERT INTO checklist_templates (org_id, name, category, frequency, fields, version, status, description, assigned_asset_id, assigned_location, qr_token, qr_revoked, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP)`
        )
        .run(
          orgId,
          String(name).trim(),
          String(category).trim(),
          frequency || 'Daily',
          JSON.stringify(fields),
          status || 'published',
          description || null,
          positiveInt(assigned_asset_id),
          assigned_location || null,
          token
        );
      logAudit(db, req.authUser, 'TEMPLATE_CREATED', 'checklist_template', info.lastInsertRowid, { name, category }, orgId);
      res.status(201).json({ id: info.lastInsertRowid, qr_token: token });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) return res.status(409).json({ error: 'A template with that name already exists' });
      res.status(500).json({ error: 'Failed to create checklist template' });
    }
  });

  router.put('/checklist-templates/:id', requireRoles(...ADMIN_ROLES, 'facility_manager'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid template ID' });
    const existing = db.prepare(`SELECT * FROM checklist_templates WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Template not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    const { name, category, frequency, fields, description, assigned_asset_id, assigned_location, status } = req.body || {};
    const nextVersion = Number(existing.version || 1) + 1;
    db.prepare(
      `UPDATE checklist_templates SET name = ?, category = ?, frequency = ?, fields = ?, version = ?, status = ?, description = ?, assigned_asset_id = ?, assigned_location = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(
      name ?? existing.name,
      category ?? existing.category,
      frequency ?? existing.frequency,
      Array.isArray(fields) ? JSON.stringify(fields) : existing.fields,
      nextVersion,
      status ?? existing.status,
      description !== undefined ? description : existing.description,
      assigned_asset_id !== undefined ? positiveInt(assigned_asset_id) : existing.assigned_asset_id,
      assigned_location !== undefined ? assigned_location : existing.assigned_location,
      id
    );
    logAudit(db, req.authUser, 'TEMPLATE_UPDATED', 'checklist_template', id, { version: nextVersion }, Number(existing.org_id));
    res.json({ ok: true, version: nextVersion });
  });

  router.delete('/checklist-templates/:id', requireRoles(...ADMIN_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid template ID' });
    const existing = db.prepare(`SELECT * FROM checklist_templates WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Template not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    db.prepare(`UPDATE checklist_templates SET status = 'archived', qr_revoked = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
    logAudit(db, req.authUser, 'TEMPLATE_ARCHIVED', 'checklist_template', id, { name: existing.name }, Number(existing.org_id));
    res.json({ ok: true });
  });

  router.post('/checklist-templates/:id/qr/regenerate', requireRoles(...MANAGER_ROLES), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid template ID' });
    const existing = db.prepare(`SELECT * FROM checklist_templates WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) return res.status(404).json({ error: 'Template not found' });
    if (!hasOrgAccess(req, Number(existing.org_id))) return res.status(403).json({ error: 'Access denied' });
    const token = generateQrToken('CHK');
    db.prepare(`UPDATE checklist_templates SET qr_token = ?, qr_revoked = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(token, id);
    res.json({ qr_token: token });
  });

  // ---- Checklist Submissions ----
  const listChecklists = (req: AuthedRequest, res: any) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT c.*, t.name as template_name, a.name as asset_name, u.name as technician_name, r.name as reviewer_name
         FROM checklists c
         LEFT JOIN checklist_templates t ON t.id = c.template_id
         LEFT JOIN assets a ON a.id = c.asset_id
         LEFT JOIN users u ON u.id = c.technician_id
         LEFT JOIN users r ON r.id = c.reviewer_id
         WHERE c.org_id = ?
         ORDER BY c.id DESC LIMIT 200`
      )
      .all(orgId) as Array<Record<string, unknown>>;
    res.json(
      rows.map((r) => ({
        ...r,
        data: safeJsonParse<Record<string, unknown>>(r.data, {}),
      }))
    );
  };

  router.get('/checklists', listChecklists);
  router.get('/checklists/all', listChecklists);

  router.post('/checklists', requireRoles(...ENGINEER_ROLES, 'safety_officer'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { template_id, asset_id, site_id, data, signature, idempotency_key, exception_notes } = req.body || {};
    const tplId = positiveInt(template_id);
    if (!tplId || !data || typeof data !== 'object') {
      return res.status(400).json({ error: 'Valid template_id and checklist response data are required' });
    }
    const tpl = db.prepare(`SELECT * FROM checklist_templates WHERE id = ?`).get(tplId) as Record<string, unknown> | undefined;
    if (!tpl || !hasOrgAccess(req, Number(tpl.org_id))) {
      return res.status(404).json({ error: 'Checklist template not found' });
    }

    if (idempotency_key && typeof idempotency_key === 'string') {
      const dup = db
        .prepare(`SELECT id FROM checklists WHERE idempotency_key = ? AND org_id = ?`)
        .get(idempotency_key, orgId) as { id: number } | undefined;
      if (dup) return res.json({ id: dup.id, duplicate: true });
    }

    const fields = safeJsonParse<ChecklistField[]>(tpl.fields, []);
    const answers = data as Record<string, unknown>;
    const exceptions: string[] = [];

    for (const f of fields) {
      const val = answers[f.id] ?? answers[f.label];
      if (f.required && (val === undefined || val === null || String(val).trim() === '')) {
        return res.status(400).json({ error: `Mandatory field "${f.label}" is missing` });
      }
      if (val !== undefined && val !== null && val !== '') {
        if ((f.type === 'number' || f.type === 'meter') && (f.min !== undefined || f.max !== undefined)) {
          const num = Number(val);
          if (Number.isFinite(num)) {
            if (f.min !== undefined && num < Number(f.min)) exceptions.push(`${f.label}: ${num} below min ${f.min}`);
            if (f.max !== undefined && num > Number(f.max)) exceptions.push(`${f.label}: ${num} above max ${f.max}`);
          }
        }
        const sval = String(val).toLowerCase();
        if (sval === 'fail' || sval === 'not ok' || sval === 'no' || sval === 'critical' || sval === 'poor') {
          exceptions.push(`${f.label}: ${val}`);
        }
      }
    }

    const hasExceptions = exceptions.length > 0 ? 1 : 0;
    const mergedExceptionNotes = [exception_notes, ...exceptions].filter(Boolean).join('; ') || null;

    const info = db
      .prepare(
        `INSERT INTO checklists (org_id, site_id, asset_id, template_id, template_version, type, category, data, technician_id, status, has_exceptions, exception_notes, signature, idempotency_key, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      )
      .run(
        orgId,
        positiveInt(site_id),
        positiveInt(asset_id) ?? positiveInt(tpl.assigned_asset_id),
        tplId,
        Number(tpl.version || 1),
        tpl.category,
        tpl.name,
        JSON.stringify(answers),
        req.authUser!.id,
        hasExceptions,
        mergedExceptionNotes,
        signature || null,
        idempotency_key || null
      );
    logAudit(
      db,
      req.authUser,
      hasExceptions ? 'CHECKLIST_SUBMITTED_EXCEPTION' : 'CHECKLIST_SUBMITTED',
      'checklist',
      info.lastInsertRowid,
      { template: tpl.name, exceptions: exceptions.length },
      orgId
    );
    res.status(201).json({ id: info.lastInsertRowid, has_exceptions: hasExceptions === 1, exceptions });
  });

  router.post('/checklists/:id/review', requireRoles(...MANAGER_ROLES, 'safety_officer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid checklist ID' });
    const existing = db.prepare(`SELECT * FROM checklists WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing || !hasOrgAccess(req, Number(existing.org_id))) return res.status(404).json({ error: 'Checklist not found' });
    const { status, exception_notes } = req.body || {};
    if (!['approved', 'rejected', 'reviewed'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved, rejected, or reviewed' });
    }
    db.prepare(
      `UPDATE checklists SET status = ?, reviewer_id = ?, reviewed_at = CURRENT_TIMESTAMP, exception_notes = COALESCE(?, exception_notes) WHERE id = ?`
    ).run(status, req.authUser!.id, exception_notes || null, id);
    logAudit(db, req.authUser, `CHECKLIST_${status.toUpperCase()}`, 'checklist', id, null, Number(existing.org_id));
    res.json({ ok: true });
  });

  // ---- Service Requests / Work Orders ----
  router.get('/service-requests', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { status, priority, category } = req.query as Record<string, string | undefined>;
    const clauses = ['w.org_id = ?'];
    const params: unknown[] = [orgId];
    if (status) {
      clauses.push('w.status = ?');
      params.push(status);
    }
    if (priority) {
      clauses.push('w.priority = ?');
      params.push(priority);
    }
    if (category) {
      clauses.push('w.category = ?');
      params.push(category);
    }

    const rows = db
      .prepare(
        `SELECT w.*, a.name as asset_name, a.location as asset_location,
                u.name as assigned_to_name, sup.name as supervisor_name, s.name as site_name,
                CASE WHEN w.status NOT IN ('closed','verified','cancelled') AND w.sla_due_at IS NOT NULL AND datetime(w.sla_due_at) < datetime('now') THEN 1 ELSE 0 END as is_overdue
         FROM service_requests w
         LEFT JOIN assets a ON a.id = w.asset_id
         LEFT JOIN users u ON u.id = w.assigned_to
         LEFT JOIN users sup ON sup.id = w.supervisor_id
         LEFT JOIN sites s ON s.id = w.site_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY w.id DESC`
      )
      .all(...params);
    res.json(rows);
  });

  router.get('/service-requests/:id/history', (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid work order ID' });
    const wo = db.prepare(`SELECT org_id FROM service_requests WHERE id = ?`).get(id) as { org_id: number } | undefined;
    if (!wo || !hasOrgAccess(req, wo.org_id)) return res.status(404).json({ error: 'Work order not found' });
    const history = db.prepare(`SELECT * FROM work_order_history WHERE work_order_id = ? ORDER BY id ASC`).all(id);
    res.json(history);
  });

  router.post('/service-requests', requireRoles(...ENGINEER_ROLES, 'safety_officer', 'vendor'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.description && !b.title) {
      return res.status(400).json({ error: 'Work order title or description is required' });
    }
    const woNumber = generateWoNumber(db, orgId);
    const priority = String(b.priority || 'medium');
    const slaHours = priority === 'critical' ? 4 : priority === 'high' ? 12 : priority === 'low' ? 72 : 24;
    const slaDue = b.sla_due_at || new Date(Date.now() + slaHours * 3600 * 1000).toISOString();
    const assignedTo = positiveInt(b.assigned_to);
    const initialStatus = assignedTo ? 'assigned' : 'open';

    const info = db
      .prepare(
        `INSERT INTO service_requests (
          org_id, site_id, department_id, asset_id, wo_number, title, description, category, priority,
          status, raised_by, assigned_to, supervisor_id, sla_due_at, timestamp, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        positiveInt(b.department_id),
        positiveInt(b.asset_id),
        woNumber,
        b.title ? String(b.title).trim() : String(b.description).slice(0, 80),
        String(b.description || b.title).trim(),
        b.category || 'Corrective',
        priority,
        initialStatus,
        req.authUser!.name,
        assignedTo,
        positiveInt(b.supervisor_id),
        slaDue
      );

    db.prepare(
      `INSERT INTO work_order_history (work_order_id, org_id, from_status, to_status, actor_id, actor_name, note)
       VALUES (?, ?, NULL, ?, ?, ?, ?)`
    ).run(info.lastInsertRowid, orgId, initialStatus, req.authUser!.id, req.authUser!.name, 'Work order created');

    logAudit(db, req.authUser, 'WO_CREATED', 'work_order', info.lastInsertRowid, { woNumber, priority }, orgId);
    res.status(201).json({ id: info.lastInsertRowid, wo_number: woNumber, status: initialStatus });
  });

  router.put('/service-requests/:id', requireRoles(...ENGINEER_ROLES, 'safety_officer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid work order ID' });
    const existing = db.prepare(`SELECT * FROM service_requests WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing || !hasOrgAccess(req, Number(existing.org_id))) {
      return res.status(404).json({ error: 'Work order not found' });
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const currentStatus = String(existing.status || 'open');
    const nextStatus = b.status ? String(b.status) : currentStatus;

    if (nextStatus !== currentStatus) {
      const allowed = VALID_WO_TRANSITIONS[currentStatus] || [];
      const isAdminOverride = req.authUser!.role === 'super_admin' || req.authUser!.role === 'admin';
      if (!allowed.includes(nextStatus) && !isAdminOverride) {
        return res.status(400).json({ error: `Cannot transition work order from "${currentStatus}" to "${nextStatus}"` });
      }
      if ((nextStatus === 'verified' || nextStatus === 'closed') && !MANAGER_ROLES.includes(req.authUser!.role as any)) {
        return res.status(403).json({ error: 'Only supervisors or managers can verify/close work orders' });
      }
    }

    const startedAt = nextStatus === 'in_progress' && !existing.started_at ? new Date().toISOString() : existing.started_at;
    const completedAt =
      (nextStatus === 'completed' || nextStatus === 'closed') && !existing.completion_timestamp
        ? new Date().toISOString()
        : existing.completion_timestamp;
    const verifiedAt =
      (nextStatus === 'verified' || nextStatus === 'closed') && !existing.verified_at ? new Date().toISOString() : existing.verified_at;

    db.prepare(
      `UPDATE service_requests SET
        title = ?, description = ?, category = ?, priority = ?, status = ?, assigned_to = ?, supervisor_id = ?,
        root_cause = ?, corrective_action = ?, materials_used = ?, completion_remarks = ?,
        started_at = ?, completion_timestamp = ?, verified_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).run(
      b.title ?? existing.title,
      b.description ?? existing.description,
      b.category ?? existing.category,
      b.priority ?? existing.priority,
      nextStatus,
      b.assigned_to !== undefined ? positiveInt(b.assigned_to) : existing.assigned_to,
      b.supervisor_id !== undefined ? positiveInt(b.supervisor_id) : existing.supervisor_id,
      b.root_cause !== undefined ? b.root_cause : existing.root_cause,
      b.corrective_action !== undefined ? b.corrective_action : existing.corrective_action,
      b.materials_used !== undefined ? b.materials_used : existing.materials_used,
      b.completion_remarks !== undefined ? b.completion_remarks : existing.completion_remarks,
      startedAt,
      completedAt,
      verifiedAt,
      id
    );

    if (nextStatus !== currentStatus) {
      db.prepare(
        `INSERT INTO work_order_history (work_order_id, org_id, from_status, to_status, actor_id, actor_name, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        Number(existing.org_id),
        currentStatus,
        nextStatus,
        req.authUser!.id,
        req.authUser!.name,
        b.note || b.completion_remarks || `Status changed to ${nextStatus}`
      );

      // Advance linked PM plan next_due_date when its WO completes/closes
      if ((nextStatus === 'completed' || nextStatus === 'closed' || nextStatus === 'verified') && existing.pm_plan_id) {
        const pm = db.prepare(`SELECT * FROM pm_plans WHERE id = ?`).get(existing.pm_plan_id) as Record<string, unknown> | undefined;
        if (pm) {
          const today = new Date().toISOString().slice(0, 10);
          const nextDue = addFrequencyDate(today, String(pm.frequency || 'Monthly'));
          db.prepare(`UPDATE pm_plans SET last_completed_date = ?, next_due_date = ? WHERE id = ?`).run(today, nextDue, pm.id);
        }
      }
    }

    logAudit(db, req.authUser, 'WO_UPDATED', 'work_order', id, { from: currentStatus, to: nextStatus }, Number(existing.org_id));
    res.json({ ok: true, status: nextStatus });
  });

  // ---- Preventive Maintenance Plans ----
  router.get('/pm-plans', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const rows = db
      .prepare(
        `SELECT p.*, a.name as asset_name, t.name as template_name, u.name as assigned_to_name, s.name as site_name
         FROM pm_plans p
         LEFT JOIN assets a ON a.id = p.asset_id
         LEFT JOIN checklist_templates t ON t.id = p.template_id
         LEFT JOIN users u ON u.id = p.assigned_to
         LEFT JOIN sites s ON s.id = p.site_id
         WHERE p.org_id = ?
         ORDER BY date(p.next_due_date) ASC`
      )
      .all(orgId);
    res.json(rows);
  });

  router.post('/pm-plans', requireRoles(...MANAGER_ROLES, 'engineer'), (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const b = (req.body || {}) as Record<string, unknown>;
    if (!b.title || !b.next_due_date) {
      return res.status(400).json({ error: 'PM title and next due date are required' });
    }
    const info = db
      .prepare(
        `INSERT INTO pm_plans (org_id, site_id, asset_id, template_id, title, frequency, next_due_date, assigned_to, priority, trigger_type, meter_threshold, active, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        orgId,
        positiveInt(b.site_id),
        positiveInt(b.asset_id),
        positiveInt(b.template_id),
        String(b.title).trim(),
        b.frequency || 'Monthly',
        String(b.next_due_date),
        positiveInt(b.assigned_to),
        b.priority || 'medium',
        b.trigger_type || 'time',
        b.meter_threshold ? Number(b.meter_threshold) : null,
        b.notes || null
      );
    logAudit(db, req.authUser, 'PM_CREATED', 'pm_plan', info.lastInsertRowid, { title: b.title }, orgId);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/pm-plans/:id', requireRoles(...MANAGER_ROLES, 'engineer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid PM plan ID' });
    const existing = db.prepare(`SELECT * FROM pm_plans WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing || !hasOrgAccess(req, Number(existing.org_id))) return res.status(404).json({ error: 'PM plan not found' });
    const b = (req.body || {}) as Record<string, unknown>;
    db.prepare(
      `UPDATE pm_plans SET title = ?, frequency = ?, next_due_date = ?, asset_id = ?, template_id = ?, assigned_to = ?, priority = ?, active = ?, notes = ? WHERE id = ?`
    ).run(
      b.title ?? existing.title,
      b.frequency ?? existing.frequency,
      b.next_due_date ?? existing.next_due_date,
      b.asset_id !== undefined ? positiveInt(b.asset_id) : existing.asset_id,
      b.template_id !== undefined ? positiveInt(b.template_id) : existing.template_id,
      b.assigned_to !== undefined ? positiveInt(b.assigned_to) : existing.assigned_to,
      b.priority ?? existing.priority,
      b.active !== undefined ? (b.active ? 1 : 0) : existing.active,
      b.notes !== undefined ? b.notes : existing.notes,
      id
    );
    res.json({ ok: true });
  });

  router.post('/pm-plans/:id/generate-wo', requireRoles(...MANAGER_ROLES, 'engineer'), (req: AuthedRequest, res) => {
    const id = positiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid PM plan ID' });
    const pm = db.prepare(`SELECT * FROM pm_plans WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!pm || !hasOrgAccess(req, Number(pm.org_id))) return res.status(404).json({ error: 'PM plan not found' });

    const dueDate = String(pm.next_due_date);
    if (pm.last_generated_for_date === dueDate) {
      return res.status(409).json({ error: `A work order has already been generated for cycle due ${dueDate}` });
    }

    const orgId = Number(pm.org_id);
    const woNumber = generateWoNumber(db, orgId);
    const tx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO service_requests (org_id, site_id, asset_id, wo_number, title, description, category, priority, status, raised_by, assigned_to, pm_plan_id, sla_due_at, timestamp, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Preventive', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
        )
        .run(
          orgId,
          pm.site_id,
          pm.asset_id,
          woNumber,
          `[PM] ${pm.title}`,
          `Scheduled preventive maintenance (${pm.frequency}) due ${dueDate}. ${pm.notes || ''}`.trim(),
          pm.priority || 'medium',
          pm.assigned_to ? 'assigned' : 'open',
          req.authUser!.name,
          pm.assigned_to,
          id,
          `${dueDate}T18:00:00.000Z`
        );
      db.prepare(`UPDATE pm_plans SET last_generated_for_date = ? WHERE id = ?`).run(dueDate, id);
      db.prepare(
        `INSERT INTO work_order_history (work_order_id, org_id, from_status, to_status, actor_id, actor_name, note)
         VALUES (?, ?, NULL, ?, ?, ?, ?)`
      ).run(info.lastInsertRowid, orgId, pm.assigned_to ? 'assigned' : 'open', req.authUser!.id, req.authUser!.name, `Auto-generated from PM plan #${id}`);
      return Number(info.lastInsertRowid);
    });
    const woId = tx();
    logAudit(db, req.authUser, 'PM_WO_GENERATED', 'pm_plan', id, { woId, woNumber, dueDate }, orgId);
    res.status(201).json({ work_order_id: woId, wo_number: woNumber });
  });
}
