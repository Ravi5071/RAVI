import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { api, downloadCsv, downloadExcelXml } from '../api';
import { Card, PageHeader, ErrorBanner, LoadingState, EmptyState, btnPrimary, btnSecondary } from '../components/ui';

interface ReportMeta {
  key: string;
  label: string;
}

interface ReportResult {
  type: string;
  label: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  generated_at: string;
}

export function ReportsView({ orgKey }: { orgKey: number }) {
  const [catalog, setCatalog] = useState<ReportMeta[]>([]);
  const [selectedKey, setSelectedKey] = useState('monthly-summary');
  const [report, setReport] = useState<ReportResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<ReportMeta[]>('/api/reports').then(setCatalog).catch(() => {});
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.get<ReportResult>(`/api/reports/${selectedKey}`);
        setReport(res);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to generate report');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [orgKey, selectedKey]);

  return (
    <div>
      <PageHeader
        title="Reports & Analytics Center"
        subtitle="16 live database reports with safe CSV, Excel XML, and printable PDF export"
        actions={
          report && report.rows.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => downloadCsv(`fmnexus-${report.type}.csv`, report.columns, report.rows)}
                className={btnPrimary}
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => downloadExcelXml(`fmnexus-${report.type}.xls`, report.label, report.columns, report.rows)}
                className={btnSecondary}
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel
              </button>
              <button type="button" onClick={() => window.print()} className={btnSecondary}>
                <Printer className="w-4 h-4" /> Print / PDF
              </button>
            </>
          )
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Card className="p-2 h-fit no-print">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 py-2">Available Reports</div>
          <div className="space-y-0.5 max-h-[70vh] overflow-y-auto">
            {catalog.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setSelectedKey(r.key)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  selectedKey === r.key
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-3 overflow-hidden print-container">
          {loading ? (
            <LoadingState label="Generating report from live records…" />
          ) : !report || report.rows.length === 0 ? (
            <EmptyState title="No data in this report" description="Records matching this report will appear here as they are logged." />
          ) : (
            <div>
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-slate-900 dark:text-white">{report.label}</h2>
                  <p className="text-[11px] text-slate-500">{report.rows.length} row(s) · Generated {new Date(report.generated_at).toLocaleString()}</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-left uppercase tracking-wider text-slate-500">
                    <tr>
                      {report.columns.map((c) => (
                        <th key={c} className="px-3.5 py-2.5 font-bold whitespace-nowrap">{c.replace(/_/g, ' ')}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.rows.map((row, idx) => (
                      <tr key={idx}>
                        {report.columns.map((c) => (
                          <td key={c} className="px-3.5 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-200">
                            {row[c] !== null && row[c] !== undefined ? String(row[c]) : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
