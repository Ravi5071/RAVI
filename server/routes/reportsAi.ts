import { Router } from 'express';
import type Database from 'better-sqlite3';
import { GoogleGenAI } from '@google/genai';
import { resolveScopedOrgId, csvCell, type AuthedRequest } from '../auth.js';

interface ReportSpec {
  label: string;
  query: string;
  params: (orgId: number) => unknown[];
}

const REPORT_SPECS: Record<string, ReportSpec> = {
  'work-orders': {
    label: 'Work Order Report',
    query: `SELECT wo_number, title, category, priority, status, raised_by, sla_due_at, timestamp, completion_timestamp FROM service_requests WHERE org_id = ? ORDER BY id DESC`,
    params: (orgId) => [orgId],
  },
  'pm-compliance': {
    label: 'PM Compliance Report',
    query: `SELECT p.title, a.name as asset_name, p.frequency, p.next_due_date, p.last_completed_date, p.priority, CASE WHEN date(p.next_due_date) < date('now') THEN 'Overdue' ELSE 'On Track' END as compliance_status FROM pm_plans p LEFT JOIN assets a ON a.id = p.asset_id WHERE p.org_id = ? ORDER BY date(p.next_due_date) ASC`,
    params: (orgId) => [orgId],
  },
  'assets': {
    label: 'Asset Register Report',
    query: `SELECT asset_code, name, category, type, location, manufacturer, model, serial_number, amc_status, amc_expiry, criticality, operational_status FROM assets WHERE org_id = ? ORDER BY name ASC`,
    params: (orgId) => [orgId],
  },
  'checklists': {
    label: 'Inspection & Checklist Report',
    query: `SELECT c.id, t.name as template_name, c.type, a.name as asset_name, u.name as technician_name, c.status, CASE WHEN c.has_exceptions=1 THEN 'Yes' ELSE 'No' END as has_exceptions, c.exception_notes, c.timestamp FROM checklists c LEFT JOIN checklist_templates t ON t.id = c.template_id LEFT JOIN assets a ON a.id = c.asset_id LEFT JOIN users u ON u.id = c.technician_id WHERE c.org_id = ? ORDER BY c.id DESC`,
    params: (orgId) => [orgId],
  },
  'exceptions': {
    label: 'Inspection Exceptions Report',
    query: `SELECT c.id, t.name as template_name, a.name as asset_name, u.name as technician_name, c.exception_notes, c.status, c.timestamp FROM checklists c LEFT JOIN checklist_templates t ON t.id = c.template_id LEFT JOIN assets a ON a.id = c.asset_id LEFT JOIN users u ON u.id = c.technician_id WHERE c.org_id = ? AND c.has_exceptions = 1 ORDER BY c.id DESC`,
    params: (orgId) => [orgId],
  },
  'meter-readings': {
    label: 'Meter Readings Report',
    query: `SELECT meter_type, previous_reading, reading, consumption, unit, CASE WHEN is_abnormal=1 THEN 'Abnormal' ELSE 'Normal' END as status, remarks, timestamp FROM meter_readings WHERE org_id = ? ORDER BY id DESC`,
    params: (orgId) => [orgId],
  },
  'logbooks': {
    label: 'Facility Logbook Report',
    query: `SELECT l.type, l.shift, a.name as asset_name, u.name as technician_name, l.data, l.timestamp FROM logbooks l LEFT JOIN assets a ON a.id = l.asset_id LEFT JOIN users u ON u.id = l.technician_id WHERE l.org_id = ? ORDER BY l.id DESC`,
    params: (orgId) => [orgId],
  },
  'rounds': {
    label: 'Rounds Completion Report',
    query: `SELECT r.name, r.round_type, r.location, r.frequency, r.last_score, r.last_completed_at, r.status FROM rounds r WHERE r.org_id = ? ORDER BY r.name ASC`,
    params: (orgId) => [orgId],
  },
  'sustainability': {
    label: 'Sustainability & Energy Report',
    query: `SELECT record_date, energy_kwh, solar_kwh, water_kl, waste_kg, diesel_liters, notes FROM sustainability_records WHERE org_id = ? ORDER BY record_date DESC`,
    params: (orgId) => [orgId],
  },
  'amc-contracts': {
    label: 'AMC Contract Status Report',
    query: `SELECT c.contract_number, c.title, v.name as vendor_name, a.name as asset_name, c.start_date, c.end_date, c.annual_value, c.service_frequency, c.status FROM amc_contracts c LEFT JOIN vendors v ON v.id = c.vendor_id LEFT JOIN assets a ON a.id = c.asset_id WHERE c.org_id = ? ORDER BY c.end_date ASC`,
    params: (orgId) => [orgId],
  },
  'vendors': {
    label: 'Vendor Directory Report',
    query: `SELECT name, service_type, contact_person, phone, email, rating, status FROM vendors WHERE org_id = ? ORDER BY name ASC`,
    params: (orgId) => [orgId],
  },
  'inventory': {
    label: 'Inventory & Spare Parts Report',
    query: `SELECT sku, name, category, store_location, quantity, min_stock, unit, unit_cost, (quantity * unit_cost) as stock_value, CASE WHEN quantity <= min_stock THEN 'Low Stock' ELSE 'Healthy' END as stock_status FROM inventory_items WHERE org_id = ? ORDER BY name ASC`,
    params: (orgId) => [orgId],
  },
  'permits': {
    label: 'Permit to Work Report',
    query: `SELECT permit_number, permit_type, location, risk_level, valid_from, valid_to, status, description FROM permits_to_work WHERE org_id = ? ORDER BY id DESC`,
    params: (orgId) => [orgId],
  },
  'incidents': {
    label: 'Safety Incidents Report',
    query: `SELECT title, category, severity, location, status, immediate_action, reported_at FROM incidents WHERE org_id = ? ORDER BY id DESC`,
    params: (orgId) => [orgId],
  },
  'training': {
    label: 'Safety Training Compliance',
    query: `SELECT employee_name, topic, trainer, training_date, expiry_date, score, status FROM training_records WHERE org_id = ? ORDER BY training_date DESC`,
    params: (orgId) => [orgId],
  },
  'monthly-summary': {
    label: 'Executive Monthly Summary',
    query: `SELECT 'Assets' as metric, COUNT(*) as value FROM assets WHERE org_id = ?
            UNION ALL SELECT 'Open Work Orders', COUNT(*) FROM service_requests WHERE org_id = ? AND status NOT IN ('closed','verified','cancelled')
            UNION ALL SELECT 'Completed Checklists', COUNT(*) FROM checklists WHERE org_id = ?
            UNION ALL SELECT 'Checklist Exceptions', COUNT(*) FROM checklists WHERE org_id = ? AND has_exceptions = 1
            UNION ALL SELECT 'Active PM Plans', COUNT(*) FROM pm_plans WHERE org_id = ? AND active = 1
            UNION ALL SELECT 'Low Stock Items', COUNT(*) FROM inventory_items WHERE org_id = ? AND quantity <= min_stock
            UNION ALL SELECT 'Open Incidents', COUNT(*) FROM incidents WHERE org_id = ? AND status NOT IN ('closed','resolved')`,
    params: (orgId) => [orgId, orgId, orgId, orgId, orgId, orgId, orgId],
  },
};

function getLiveOrgSummary(db: Database.Database, orgId: number) {
  const assets = (db.prepare(`SELECT COUNT(*) as c FROM assets WHERE org_id = ?`).get(orgId) as { c: number }).c;
  const openWo = (db.prepare(`SELECT COUNT(*) as c FROM service_requests WHERE org_id = ? AND status NOT IN ('closed','verified','cancelled')`).get(orgId) as { c: number }).c;
  const overdueWo = (
    db.prepare(`SELECT COUNT(*) as c FROM service_requests WHERE org_id = ? AND status NOT IN ('closed','verified','cancelled') AND sla_due_at IS NOT NULL AND datetime(sla_due_at) < datetime('now')`).get(orgId) as { c: number }
  ).c;
  const overduePm = (db.prepare(`SELECT COUNT(*) as c FROM pm_plans WHERE org_id = ? AND active = 1 AND date(next_due_date) < date('now')`).get(orgId) as { c: number }).c;
  const expiringAmc = (db.prepare(`SELECT COUNT(*) as c FROM amc_contracts WHERE org_id = ? AND status = 'active' AND date(end_date) <= date('now', '+45 day')`).get(orgId) as { c: number }).c;
  const lowStock = db.prepare(`SELECT name, sku, quantity, min_stock FROM inventory_items WHERE org_id = ? AND quantity <= min_stock`).all(orgId) as Array<Record<string, unknown>>;
  const abnormalMeters = db.prepare(`SELECT meter_type, reading, consumption, unit, timestamp FROM meter_readings WHERE org_id = ? AND is_abnormal = 1 ORDER BY id DESC LIMIT 5`).all(orgId) as Array<Record<string, unknown>>;
  const openIncidents = (db.prepare(`SELECT COUNT(*) as c FROM incidents WHERE org_id = ? AND status NOT IN ('closed','resolved')`).get(orgId) as { c: number }).c;
  const exceptions = (db.prepare(`SELECT COUNT(*) as c FROM checklists WHERE org_id = ? AND has_exceptions = 1`).get(orgId) as { c: number }).c;
  return { assets, openWo, overdueWo, overduePm, expiringAmc, lowStock, abnormalMeters, openIncidents, exceptions };
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.startsWith('MY_') || key.includes('PLACEHOLDER')) return null;
  try {
    return new GoogleGenAI({ apiKey: key });
  } catch {
    return null;
  }
}

export function registerReportAiRoutes(router: Router, db: Database.Database) {
  router.get('/reports', (_req, res) => {
    res.json(Object.entries(REPORT_SPECS).map(([key, spec]) => ({ key, label: spec.label })));
  });

  router.get('/reports/:type', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const type = String(req.params.type || '');
    const spec = REPORT_SPECS[type];
    if (!spec) return res.status(404).json({ error: 'Unknown report type' });

    const rows = db.prepare(spec.query).all(...spec.params(orgId)) as Array<Record<string, unknown>>;
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

    if (req.query.format === 'csv') {
      const lines = [columns.map(csvCell).join(',')];
      for (const r of rows) {
        lines.push(columns.map((c) => csvCell(r[c])).join(','));
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="fmnexus-${type}.csv"`);
      return res.send(lines.join('\r\n'));
    }

    res.json({ type, label: spec.label, columns, rows, generated_at: new Date().toISOString() });
  });

  router.get('/ai/predictive-alerts', (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const alerts: Array<{ id: string; severity: 'critical' | 'warning' | 'info'; category: string; title: string; recommendation: string }> = [];

    const overduePm = db
      .prepare(`SELECT id, title, next_due_date FROM pm_plans WHERE org_id = ? AND active = 1 AND date(next_due_date) < date('now') LIMIT 5`)
      .all(orgId) as Array<{ id: number; title: string; next_due_date: string }>;
    for (const pm of overduePm) {
      alerts.push({
        id: `pm-${pm.id}`,
        severity: 'critical',
        category: 'Preventive Maintenance',
        title: `Overdue PM: ${pm.title} (due ${pm.next_due_date})`,
        recommendation: 'Generate the cycle work order immediately and assign an on-shift technician.',
      });
    }

    const expiringAmcs = db
      .prepare(`SELECT id, title, end_date, CAST(julianday(end_date) - julianday('now') AS INTEGER) as days_left FROM amc_contracts WHERE org_id = ? AND status = 'active' AND date(end_date) <= date('now', '+60 day') LIMIT 5`)
      .all(orgId) as Array<{ id: number; title: string; end_date: string; days_left: number }>;
    for (const amc of expiringAmcs) {
      alerts.push({
        id: `amc-${amc.id}`,
        severity: amc.days_left <= 15 ? 'critical' : 'warning',
        category: 'AMC Contract',
        title: `${amc.title} expires in ${amc.days_left} days (${amc.end_date})`,
        recommendation: 'Initiate vendor renewal negotiation and SLA review to avoid coverage gaps.',
      });
    }

    const lowStock = db
      .prepare(`SELECT id, name, sku, quantity, min_stock FROM inventory_items WHERE org_id = ? AND quantity <= min_stock LIMIT 5`)
      .all(orgId) as Array<{ id: number; name: string; sku: string; quantity: number; min_stock: number }>;
    for (const item of lowStock) {
      alerts.push({
        id: `inv-${item.id}`,
        severity: item.quantity <= 0 ? 'critical' : 'warning',
        category: 'Inventory',
        title: `Low stock: ${item.name} (${item.sku}) — ${item.quantity} / min ${item.min_stock}`,
        recommendation: 'Raise a purchase request to restore safety stock before upcoming PM cycles.',
      });
    }

    const abnormalMeters = db
      .prepare(`SELECT id, meter_type, reading, consumption, unit FROM meter_readings WHERE org_id = ? AND is_abnormal = 1 ORDER BY id DESC LIMIT 4`)
      .all(orgId) as Array<{ id: number; meter_type: string; reading: number; consumption: number; unit: string }>;
    for (const m of abnormalMeters) {
      alerts.push({
        id: `mtr-${m.id}`,
        severity: 'warning',
        category: 'Energy / Utilities',
        title: `Abnormal ${m.meter_type} reading: ${m.reading} ${m.unit} (delta ${m.consumption})`,
        recommendation: 'Verify meter hardware, inspect for leaks/overload, and log remarks.',
      });
    }

    const overdueWo = db
      .prepare(`SELECT id, wo_number, title FROM service_requests WHERE org_id = ? AND status NOT IN ('closed','verified','cancelled') AND sla_due_at IS NOT NULL AND datetime(sla_due_at) < datetime('now') LIMIT 5`)
      .all(orgId) as Array<{ id: number; wo_number: string; title: string }>;
    for (const w of overdueWo) {
      alerts.push({
        id: `wo-${w.id}`,
        severity: 'critical',
        category: 'SLA Breach',
        title: `SLA breached: ${w.wo_number || `#${w.id}`} — ${w.title}`,
        recommendation: 'Escalate to supervisor and re-assign resources to close.',
      });
    }

    res.json({ alerts, generated_at: new Date().toISOString() });
  });

  router.post('/ai/assistant', async (req: AuthedRequest, res) => {
    const orgId = resolveScopedOrgId(req);
    const { prompt } = (req.body || {}) as { prompt?: string };
    const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!cleanPrompt) return res.status(400).json({ error: 'Prompt is required' });

    const summary = getLiveOrgSummary(db, orgId);
    const ai = getGeminiClient();

    if (ai) {
      try {
        const result = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `You are FM Nexus AI, an enterprise Facility Management & CMMS assistant.
Answer concisely using the following live facility metrics for the current client organization:
${JSON.stringify(summary)}

User question: ${cleanPrompt}`,
        });
        const text = result.text || 'No response generated.';
        return res.json({ answer: text, source: 'gemini-2.5-flash', summary });
      } catch {
        // Fallback to live DB analytics below
      }
    }

    const lines = [
      `Based on your live FM Nexus database (analytics mode — configure GEMINI_API_KEY in AI Studio Secrets for full AI reasoning):`,
      `• Assets registered: ${summary.assets}`,
      `• Open work orders: ${summary.openWo} (${summary.overdueWo} overdue SLA)`,
      `• Overdue PM plans: ${summary.overduePm}`,
      `• AMC contracts expiring within 45 days: ${summary.expiringAmc}`,
      `• Low-stock spare parts: ${summary.lowStock.length}${summary.lowStock.length ? ` (${summary.lowStock.map((i) => i.name).join(', ')})` : ''}`,
      `• Open safety incidents: ${summary.openIncidents} | Checklist exceptions: ${summary.exceptions}`,
    ];
    if (summary.abnormalMeters.length > 0) {
      lines.push(`• Abnormal meter spikes detected: ${summary.abnormalMeters.map((m) => `${m.meter_type}: ${m.reading} ${m.unit}`).join('; ')}`);
    }
    res.json({ answer: lines.join('\n'), source: 'live-db-analytics', summary });
  });

  router.post('/ai/wo-suggest', async (req: AuthedRequest, res) => {
    const { title, description } = (req.body || {}) as { title?: string; description?: string };
    const text = `${title || ''} ${description || ''}`.toLowerCase();
    if (!text.trim()) return res.status(400).json({ error: 'Provide a work order title or description' });

    const ai = getGeminiClient();
    if (ai) {
      try {
        const result = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `Triage this facility maintenance issue and reply ONLY as compact JSON with keys "category" (MEP|HVAC|Electrical|Fire Safety|Plumbing|Housekeeping|Civil|IT), "priority" (low|medium|high|critical), "checklist_hint", "possible_root_cause". Issue: ${title || ''} - ${description || ''}`,
        });
        const raw = (result.text || '').replace(/```json|```/g, '').trim();
        return res.json({ suggestion: JSON.parse(raw), source: 'gemini-2.5-flash' });
      } catch {
        // deterministic triage fallback below
      }
    }

    let category = 'Corrective';
    let priority = 'medium';
    let hint = 'Isolate area, inspect asset condition, test operation, and record remarks.';
    let cause = 'Normal wear or calibration drift';

    if (/fire|smoke|alarm|sprinkler|hydrant|panel/.test(text)) {
      category = 'Fire Safety';
      priority = 'critical';
      hint = 'Inspect FACP loop, verify pressure gauge & battery backup, alert safety officer.';
      cause = 'Sensor fault, low pressure, or power disruption';
    } else if (/dg|generator|power|voltage|breaker|transformer|ups|electrical|shock/.test(text)) {
      category = 'Electrical';
      priority = 'high';
      hint = 'Follow LOTO procedure, verify phase voltages, check relays and breaker trip log.';
      cause = 'Load imbalance, loose termination, or battery degradation';
    } else if (/chiller|ahu|ac|hvac|cooling|temp|compressor/.test(text)) {
      category = 'HVAC';
      priority = 'high';
      hint = 'Check chilled water ΔT, clean air filters, inspect belt tension and refrigerant pressure.';
      cause = 'Clogged filters, refrigerant leak, or actuator fault';
    } else if (/water|leak|pump|stp|pipe|valve|sewage|flush/.test(text)) {
      category = 'Plumbing';
      priority = 'medium';
      hint = 'Shut local isolation valve, inspect seal/gasket, verify pump auto-cutout.';
      cause = 'Mechanical seal wear or stuck float switch';
    } else if (/clean|spill|washroom|housekeep|trash|odor/.test(text)) {
      category = 'Housekeeping';
      priority = 'low';
      hint = 'Deploy signage, sanitize affected area, replenish consumables.';
      cause = 'Scheduled cleaning cycle exceeded';
    }

    res.json({
      suggestion: { category, priority, checklist_hint: hint, possible_root_cause: cause },
      source: 'rule-triage',
    });
  });
}
