const STYLES = {
  // User statuses
  Active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Inactive: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  Deactivated: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  Locked: 'bg-red-500/20 text-red-300 border-red-500/40',
  // Alert severities
  Low: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  High: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  Critical: 'bg-red-600/25 text-red-200 border-red-500/50',
  // Alert / Audit statuses
  Open: 'bg-red-500/15 text-red-300 border-red-500/30',
  Investigating: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  SUCCESS: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  FAILED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  DENIED: 'bg-red-500/15 text-red-300 border-red-500/30',
  ALERT: 'bg-orange-500/15 text-orange-300 border-orange-500/30'
};

export default function StatusBadge({ value }) {
  const cls = STYLES[value] || 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {value}
    </span>
  );
}
