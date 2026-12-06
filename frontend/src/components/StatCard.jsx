export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'blue' }) {
  const accentClasses = {
    blue: 'border-blue-500/30 text-blue-400 bg-blue-500/10',
    emerald: 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10',
    amber: 'border-amber-500/30 text-amber-400 bg-amber-500/10',
    red: 'border-red-500/30 text-red-400 bg-red-500/10',
    slate: 'border-slate-600/40 text-slate-300 bg-slate-700/30'
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-navy-900 p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-2 text-2xl font-bold text-white">{value ?? '—'}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`rounded-lg border p-2.5 ${accentClasses[accent] || accentClasses.blue}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
