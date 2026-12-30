// Session token is held strictly in JS memory (never written to localStorage/sessionStorage)
let authToken: string | null = null;
let activeOrgId: number | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setActiveOrgId(orgId: number | null) {
  activeOrgId = orgId;
}

export function getActiveOrgId(): number | null {
  return activeOrgId;
}

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorizedHandler = fn;
}

function appendOrgScope(path: string): string {
  if (!activeOrgId || !path.startsWith('/api/')) return path;
  if (path.includes('org_id=')) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}org_id=${encodeURIComponent(String(activeOrgId))}`;
}

export async function apiRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const url = options.method === undefined || options.method === 'GET' ? appendOrgScope(path) : path;
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  let body = options.body;
  if (activeOrgId && options.body && typeof options.body === 'string' && headers['Content-Type'] === 'application/json') {
    try {
      const parsed = JSON.parse(options.body);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.org_id === undefined) {
        body = JSON.stringify({ ...parsed, org_id: activeOrgId });
      }
    } catch {
      // leave body unchanged
    }
  }

  const res = await fetch(url, { ...options, headers, body });
  if (res.status === 401 && path !== '/api/login') {
    onUnauthorizedHandler?.();
  }
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || `Request failed (${res.status})`);
    }
    throw new Error(`Request failed (${res.status})`);
  }
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export const api = {
  get: <T = any>(path: string) => apiRequest<T>(path, { method: 'GET' }),
  post: <T = any>(path: string, data?: unknown) =>
    apiRequest<T>(path, { method: 'POST', body: data !== undefined ? JSON.stringify(data) : undefined }),
  put: <T = any>(path: string, data?: unknown) =>
    apiRequest<T>(path, { method: 'PUT', body: data !== undefined ? JSON.stringify(data) : undefined }),
  del: <T = any>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
};

export function safeOpenUrl(raw: string | null | undefined) {
  if (!raw) return;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    window.open(trimmed, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
    }
  } catch {
    // Reject unsafe or malformed URLs
  }
}

export function neutralizeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function downloadCsv(filename: string, columns: string[], rows: Array<Record<string, unknown>>) {
  const lines = [columns.map(neutralizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => neutralizeCsvCell(row[c])).join(','));
  }
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

export function downloadExcelXml(filename: string, sheetTitle: string, columns: string[], rows: Array<Record<string, unknown>>) {
  const esc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const safeSheet = esc(sheetTitle.slice(0, 31));
  const headerRow = columns.map((c) => `<Cell><Data ss:Type="String">${esc(c)}</Data></Cell>`).join('');
  const bodyRows = rows
    .map((r) => {
      const cells = columns
        .map((c) => {
          const val = r[c];
          const str = typeof val === 'string' && /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
          return `<Cell><Data ss:Type="String">${esc(str)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');
  const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${safeSheet}"><Table><Row>${headerRow}</Row>${bodyRows}</Table></Worksheet></Workbook>`;
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

// XSS-safe printable QR label using DOM nodes (no HTML interpolation of user strings)
export function printQrLabel(title: string, subtitle: string, code: string, svgElement: SVGSVGElement | null) {
  const win = window.open('', '_blank', 'width=420,height=520');
  if (!win) return;
  const doc = win.document;
  doc.open();
  doc.write('<!doctype html><html><head><title>QR Label</title></head><body></body></html>');
  doc.close();

  const style = doc.createElement('style');
  style.textContent = `
    body { font-family: system-ui, sans-serif; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; color: #0f172a; }
    .card { border: 2px solid #0f172a; border-radius: 12px; padding: 24px; text-align: center; width: 280px; }
    .brand { font-size: 11px; letter-spacing: 0.14em; font-weight: 800; color: #0284c7; margin-bottom: 12px; }
    .title { font-size: 16px; font-weight: 800; margin: 12px 0 4px; }
    .sub { font-size: 12px; color: #475569; margin-bottom: 8px; }
    .code { font-family: monospace; font-size: 13px; background: #f1f5f9; padding: 6px 10px; border-radius: 6px; display: inline-block; font-weight: 700; }
    svg { width: 180px; height: 180px; }
  `;
  doc.head.appendChild(style);

  const card = doc.createElement('div');
  card.className = 'card';
  const brand = doc.createElement('div');
  brand.className = 'brand';
  brand.textContent = 'FM NEXUS • ASSET TAG';
  card.appendChild(brand);

  if (svgElement) {
    const cloned = doc.importNode(svgElement, true);
    card.appendChild(cloned);
  }

  const t = doc.createElement('div');
  t.className = 'title';
  t.textContent = title;
  card.appendChild(t);

  const s = doc.createElement('div');
  s.className = 'sub';
  s.textContent = subtitle;
  card.appendChild(s);

  const c = doc.createElement('div');
  c.className = 'code';
  c.textContent = code;
  card.appendChild(c);

  doc.body.appendChild(card);
  setTimeout(() => win.print(), 200);
}

export function roleLabel(role: string): string {
  return role
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { dateStyle: 'medium' });
}
