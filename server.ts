import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const db = new Database("fmnexus.db");

// Initialize Database Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT, -- technician, supervisor, admin, super_admin
    name TEXT,
    entrepreneur_code TEXT
  );

  CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    type TEXT,
    location TEXT,
    amc_status TEXT, -- Under AMC, Non-AMC
    amc_expiry DATE,
    qr_code TEXT
  );

  CREATE TABLE IF NOT EXISTS checklist_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    category TEXT, -- MEP, Fire, HK
    frequency TEXT,
    fields TEXT -- JSON string of questions
  );

  CREATE TABLE IF NOT EXISTS checklists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id INTEGER,
    template_id INTEGER,
    type TEXT, -- MEP, Fire, HK
    category TEXT, -- DG, LIFT, Transformer, etc.
    data TEXT, -- JSON string of answers
    technician_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(asset_id) REFERENCES assets(id),
    FOREIGN KEY(template_id) REFERENCES checklist_templates(id),
    FOREIGN KEY(technician_id) REFERENCES users(id)
  );
`);

// Seed Templates
const templateCount = db.prepare("SELECT COUNT(*) as count FROM checklist_templates").get() as { count: number };
if (templateCount.count === 0) {
  const insertTemplate = db.prepare("INSERT INTO checklist_templates (name, category, frequency, fields) VALUES (?, ?, ?, ?)");
  
  const templates = [
    {
      name: "Transformer", category: "MEP", frequency: "Weekly",
      fields: JSON.stringify([
        { label: "Check HT Fuse's", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check CT/PT Working Condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Clean the panel with Air-Blower & Duster", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Check Silcon Gel Colour", type: "select", options: ["Blue", "Pink"] },
        { label: "Check Main Neutral and Earth Connections", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Comments", type: "text" }
      ])
    },
    {
      name: "Generator (DG)", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Check the Engine oil Level", type: "number" },
        { label: "Check the Radiator Condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check the V-Belt Condition", type: "select", options: ["Normal", "Abnormal"] },
        { label: "Check the Self Motor Condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check the Charger Alternator Condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Note Down Battery Voltage", type: "number" },
        { label: "Check the Radiater Coolant Level", type: "select", options: ["High", "Medium", "Low"] },
        { label: "Check the Fuel Level", type: "number" },
        { label: "Check the Voltage (V1)", type: "number" },
        { label: "Check the Voltage (V2)", type: "number" },
        { label: "Check the Voltage (V3)", type: "number" },
        { label: "Check the Filter Condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check the Proper Cleaning", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Check the oil Temperature", type: "number" },
        { label: "Comments", type: "text" }
      ])
    },
    {
      name: "Lifts", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Check the cleaning of the Car", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Check Lift Car Emergency Light", type: "select", options: ["Working", "Not Working"] },
        { label: "Check Car COP button & Landing call button", type: "select", options: ["Working", "Not Working"] },
        { label: "Check Car Door status", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check Car Fan", type: "select", options: ["Working", "Not Working"] },
        { label: "Check Door sensor", type: "select", options: ["Working", "Not Working"] },
        { label: "Check Rope condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check Noise & vibration", type: "select", options: ["Normal", "Abnormal"] },
        { label: "Check Main control panel", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check Room cleaning", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Air conditioning system", type: "select", options: ["Working", "Not Working"] },
        { label: "Fire Extinguisher", type: "select", options: ["Available", "Not Available"] },
        { label: "Room light status", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check cleaning of the Lift Pit", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Comments", type: "text" }
      ])
    },
    {
      name: "UPS", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Volts In", type: "number" },
        { label: "Volts Out", type: "number" },
        { label: "Frequency In", type: "number" },
        { label: "Frequency Out", type: "number" },
        { label: "Battery Voltage", type: "number" },
        { label: "Battery Charge AMPS", type: "number" },
        { label: "Status", type: "select", options: ["Working", "Not Working"] },
        { label: "Remarks", type: "text" }
      ])
    },
    {
      name: "RO Plant", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Sand Filter Backwash Start Time", type: "text" },
        { label: "Sand Filter Backwash End Time", type: "text" },
        { label: "Antiscalant Dosing Pump Condition", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Hardness", type: "number" },
        { label: "TDS", type: "number" },
        { label: "PH", type: "number" },
        { label: "Conductivity", type: "number" },
        { label: "Inlet Pressure", type: "number" },
        { label: "Filter Pressure", type: "number" },
        { label: "Remarks", type: "text" }
      ])
    },
    {
      name: "Fire DG", category: "Fire", frequency: "15 Days",
      fields: JSON.stringify([
        { label: "Check the injector handle", type: "select", options: ["Open", "Close"] },
        { label: "Check fuel tank level", type: "select", options: ["Medium", "High"] },
        { label: "Check for any leakage", type: "select", options: ["No leakage", "Leakage found"] },
        { label: "Check engine oil level", type: "select", options: ["Low", "High"] },
        { label: "Running time in minutes", type: "number" },
        { label: "Comments", type: "text" }
      ])
    },
    {
      name: "Air Compressor", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Check the Electrical Connections", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check the air Filters", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Check auto/ manual status of condensate", type: "select", options: ["Auto", "Manual"] },
        { label: "Check for any leakage of Air", type: "select", options: ["Leak", "No Leak"] },
        { label: "Drain out the Water from the Tank", type: "select", options: ["Done", "Not Done"] },
        { label: "Comments", type: "text" }
      ])
    },
    {
      name: "STP", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Check the Cable Connection", type: "select", options: ["Ok", "Not OK"] },
        { label: "Check the blower condition", type: "select", options: ["On", "Off"] },
        { label: "Add 10 Kg of Hypo Chloride", type: "select", options: ["Done", "Not Done"] },
        { label: "Fill the DMF tank with Water", type: "select", options: ["Done", "Not Done"] },
        { label: "Remarks", type: "text" }
      ])
    },
    {
      name: "Split AC", category: "MEP", frequency: "15 Days",
      fields: JSON.stringify([
        { label: "Clean fan motor", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Check speeds of motor", type: "select", options: ["Ok", "Not Ok"] },
        { label: "Clean Air Blower", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Clean pre-filter", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Check Compressor over heating", type: "select", options: ["No", "Yes"] },
        { label: "Remarks", type: "text" }
      ])
    },
    {
      name: "NICU & OT", category: "MEP", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Oxygen Outlet Leakage", type: "select", options: ["Leakage", "No Leakage"] },
        { label: "Air Outlet Leakage", type: "select", options: ["Leakage", "No Leakage"] },
        { label: "Vacuum Outlet Leakage", type: "select", options: ["Leakage", "No Leakage"] },
        { label: "O2 line Pressure", type: "number" },
        { label: "Air Line Pressure", type: "number" },
        { label: "Vacuum Regulator Pressure", type: "number" },
        { label: "All Lights Working", type: "select", options: ["Working", "Not Working"] },
        { label: "Remarks", type: "text" }
      ])
    },
    {
      name: "Cafeteria", category: "HK", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Floor Cleaning", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Table Sanitization", type: "select", options: ["Done", "Not Done"] },
        { label: "Dustbin Clearance", type: "select", options: ["Done", "Not Done"] },
        { label: "Handwash Availability", type: "select", options: ["Available", "Not Available"] },
        { label: "Remarks", type: "text" }
      ])
    },
    {
      name: "Wash Room", category: "HK", frequency: "Daily",
      fields: JSON.stringify([
        { label: "Floor Dryness", type: "select", options: ["Dry", "Wet"] },
        { label: "Mirror Cleaning", type: "select", options: ["Clean", "Not Clean"] },
        { label: "Soap Dispenser Refill", type: "select", options: ["Done", "Not Required"] },
        { label: "Odor Check", type: "select", options: ["Fresh", "Bad"] },
        { label: "Remarks", type: "text" }
      ])
    }
  ];

  templates.forEach(t => insertTemplate.run(t.name, t.category, t.frequency, t.fields));
}

db.exec(`
  CREATE TABLE IF NOT EXISTS logbooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT, -- DG Running, Fire Diesel
    data TEXT, -- JSON string
    technician_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(technician_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS meter_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meter_type TEXT, -- Water, HT, STP
    reading REAL,
    technician_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(technician_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS service_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    description TEXT,
    status TEXT DEFAULT 'open', -- open, pending, closed
    raised_by TEXT,
    assigned_to INTEGER,
    supervisor_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    completion_timestamp DATETIME,
    FOREIGN KEY(assigned_to) REFERENCES users(id),
    FOREIGN KEY(supervisor_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    type TEXT, -- SOP, Certificate, AMC
    url TEXT,
    uploaded_by INTEGER,
    upload_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(uploaded_by) REFERENCES users(id)
  );
`);

// Seed initial users if empty
const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  const insertUser = db.prepare("INSERT INTO users (username, password, role, name, entrepreneur_code) VALUES (?, ?, ?, ?, ?)");
  insertUser.run("tech", "password", "technician", "John Tech", "E001");
  insertUser.run("super", "password", "supervisor", "Sarah Super", "E001");
  insertUser.run("admin", "password", "admin", "Admin User", "E001");
  insertUser.run("sadmin", "password", "super_admin", "Super Admin", "MASTER");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // --- API Routes ---

  // Auth
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ?").get(username, password);
    if (user) {
      res.json({ success: true, user });
    } else {
      res.status(401).json({ success: false, message: "Invalid credentials" });
    }
  });

  // Checklist Templates
  app.get("/api/checklist-templates", (req, res) => {
    const templates = db.prepare("SELECT * FROM checklist_templates").all();
    res.json(templates);
  });

  app.post("/api/checklist-templates", (req, res) => {
    const { name, category, frequency, fields } = req.body;
    db.prepare("INSERT INTO checklist_templates (name, category, frequency, fields) VALUES (?, ?, ?, ?)").run(name, category, frequency, JSON.stringify(fields));
    res.json({ success: true });
  });

  app.put("/api/checklist-templates/:id", (req, res) => {
    const { id } = req.params;
    const { name, category, frequency, fields } = req.body;
    db.prepare("UPDATE checklist_templates SET name = ?, category = ?, frequency = ?, fields = ? WHERE id = ?").run(name, category, frequency, JSON.stringify(fields), id);
    res.json({ success: true });
  });

  app.delete("/api/checklist-templates/:id", (req, res) => {
    const { id } = req.params;
    db.prepare("DELETE FROM checklist_templates WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // Log Books
  app.get("/api/logbooks", (req, res) => {
    const logs = db.prepare("SELECT * FROM logbooks ORDER BY timestamp DESC").all();
    res.json(logs);
  });

  app.post("/api/logbooks", (req, res) => {
    const { type, data, technician_id } = req.body;
    db.prepare("INSERT INTO logbooks (type, data, technician_id) VALUES (?, ?, ?)").run(type, JSON.stringify(data), technician_id);
    res.json({ success: true });
  });

  // Meter Readings
  app.get("/api/meter-readings", (req, res) => {
    const readings = db.prepare("SELECT * FROM meter_readings ORDER BY timestamp DESC").all();
    res.json(readings);
  });

  app.post("/api/meter-readings", (req, res) => {
    const { meter_type, reading, technician_id } = req.body;
    db.prepare("INSERT INTO meter_readings (meter_type, reading, technician_id) VALUES (?, ?, ?)").run(meter_type, reading, technician_id);
    res.json({ success: true });
  });

  // Checklists (Get all for reports)
  app.get("/api/checklists/all", (req, res) => {
    const checklists = db.prepare(`
      SELECT c.*, a.name as asset_name, u.username as technician_name 
      FROM checklists c
      JOIN assets a ON c.asset_id = a.id
      JOIN users u ON c.technician_id = u.id
      ORDER BY c.timestamp DESC
    `).all();
    res.json(checklists);
  });

  app.post("/api/assets", (req, res) => {
    const { name, type, location, amc_status, amc_expiry } = req.body;
    const info = db.prepare("INSERT INTO assets (name, type, location, amc_status, amc_expiry) VALUES (?, ?, ?, ?, ?)").run(name, type, location, amc_status, amc_expiry);
    res.json({ id: info.lastInsertRowid });
  });

  // Checklists
  app.post("/api/checklists", (req, res) => {
    const { asset_id, type, category, data, technician_id } = req.body;
    db.prepare("INSERT INTO checklists (asset_id, type, category, data, technician_id) VALUES (?, ?, ?, ?, ?)").run(asset_id, type, category, JSON.stringify(data), technician_id);
    res.json({ success: true });
  });

  app.get("/api/checklists", (req, res) => {
    const checklists = db.prepare(`
      SELECT c.*, a.name as asset_name, u.name as technician_name 
      FROM checklists c
      LEFT JOIN assets a ON c.asset_id = a.id
      LEFT JOIN users u ON c.technician_id = u.id
      ORDER BY c.timestamp DESC
    `).all();
    res.json(checklists);
  });

  // Service Requests
  app.get("/api/service-requests", (req, res) => {
    const requests = db.prepare(`
      SELECT sr.*, u.name as assigned_name 
      FROM service_requests sr
      LEFT JOIN users u ON sr.assigned_to = u.id
      ORDER BY sr.timestamp DESC
    `).all();
    res.json(requests);
  });

  app.post("/api/service-requests", (req, res) => {
    const { description, raised_by } = req.body;
    db.prepare("INSERT INTO service_requests (description, raised_by) VALUES (?, ?)").run(description, raised_by);
    res.json({ success: true });
  });

  app.patch("/api/service-requests/:id", (req, res) => {
    const { id } = req.params;
    const { status, assigned_to, supervisor_id } = req.body;
    if (status === 'closed') {
      db.prepare("UPDATE service_requests SET status = ?, completion_timestamp = CURRENT_TIMESTAMP WHERE id = ?").run(status, id);
    } else {
      db.prepare("UPDATE service_requests SET status = ?, assigned_to = ?, supervisor_id = ? WHERE id = ?").run(status, assigned_to, supervisor_id, id);
    }
    res.json({ success: true });
  });

  // Documents
  app.get("/api/documents", (req, res) => {
    const docs = db.prepare("SELECT * FROM documents ORDER BY upload_date DESC").all();
    res.json(docs);
  });

  app.post("/api/documents", (req, res) => {
    const { title, type, url, uploaded_by } = req.body;
    db.prepare("INSERT INTO documents (title, type, url, uploaded_by) VALUES (?, ?, ?, ?)").run(title, type, url, uploaded_by);
    res.json({ success: true });
  });

  // Users Management (Admin/Super Admin)
  app.get("/api/users", (req, res) => {
    const users = db.prepare("SELECT id, username, role, name, entrepreneur_code FROM users").all();
    res.json(users);
  });

  app.post("/api/users", (req, res) => {
    const { username, password, role, name, entrepreneur_code } = req.body;
    db.prepare("INSERT INTO users (username, password, role, name, entrepreneur_code) VALUES (?, ?, ?, ?, ?)").run(username, password, role, name, entrepreneur_code);
    res.json({ success: true });
  });

  // --- Vite Middleware ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
