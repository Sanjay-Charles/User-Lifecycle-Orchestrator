import { useState } from 'react';
import { Download, FileBarChart2 } from 'lucide-react';
import { extractApiError, reportsApi } from '../services/api';
import { useAsyncData } from '../hooks/useAsyncData';
import { EmptyState, ErrorBanner, LoadingSpinner, SuccessBanner } from '../components/StateFeedback';

const REPORT_TYPES = [
  { id: 'users', label: 'User Directory & Access Report', filename: 'ulo-users-report.csv' },
  { id: 'security', label: 'Security Alerts Report', filename: 'ulo-security-report.csv' },
  { id: 'lifecycle', label: 'Identity Lifecycle Events Report', filename: 'ulo-lifecycle-report.csv' }
];

export default function ReportsPage() {
  const [selectedType, setSelectedType] = useState('users');
  const [downloading, setDownloading] = useState(false);
  const [dlError, setDlError] = useState('');
  const [dlSuccess, setDlSuccess] = useState('');

  const { data, loading, error, reload } = useAsyncData(
    () => reportsApi.fetchJson(selectedType),
    [selectedType]
  );

  const activeMeta = REPORT_TYPES.find((r) => r.id === selectedType);

  const handleDownloadCsv = async () => {
    setDlError('');
    setDlSuccess('');
    setDownloading(true);
    try {
      await reportsApi.downloadCsv(selectedType, activeMeta?.filename);
      setDlSuccess(`Downloaded ${activeMeta?.filename}`);
    } catch (err) {
      setDlError(extractApiError(err));
    } finally {
      setDownloading(false);
    }
  };

  const rows = data?.data || [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Compliance Reports &amp; CSV Export</h1>
          <p className="text-sm text-slate-400">
            Real-time database exports with CSV formula-injection neutralization.
          </p>
        </div>

        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>{downloading ? 'Exporting...' : 'Export CSV'}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.id}
            type="button"
            onClick={() => setSelectedType(rt.id)}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
              selectedType === rt.id
                ? 'border-blue-500/50 bg-blue-600/20 text-blue-200'
                : 'border-slate-800 bg-navy-900 text-slate-400 hover:text-white'
            }`}
          >
            <FileBarChart2 className="h-4 w-4" />
            <span>{rt.label}</span>
          </button>
        ))}
      </div>

      <ErrorBanner message={dlError || error} onRetry={reload} />
      <SuccessBanner message={dlSuccess} onDismiss={() => setDlSuccess('')} />

      <div className="rounded-xl border border-slate-800 bg-navy-900 overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Generating report preview from MySQL..." />
        ) : rows.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Report contains 0 records" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-navy-950/60 uppercase tracking-wider text-slate-400">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rows.slice(0, 50).map((row, idx) => (
                  <tr key={row.id || idx} className="hover:bg-navy-800/40">
                    {columns.map((col) => {
                      const val = row[col];
                      const display =
                        val === null || val === undefined
                          ? '—'
                          : typeof val === 'object'
                          ? JSON.stringify(val)
                          : String(val);
                      return (
                        <td key={col} className="px-4 py-3 text-slate-300 max-w-xs truncate">
                          {display}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
