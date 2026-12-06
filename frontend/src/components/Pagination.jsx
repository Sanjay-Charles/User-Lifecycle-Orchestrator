export default function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
      <span>
        Page <strong className="text-slate-200">{page}</strong> of{' '}
        <strong className="text-slate-200">{totalPages}</strong> ({total} total)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-md border border-slate-700 bg-navy-800 px-3 py-1.5 text-slate-200 disabled:opacity-40 hover:bg-navy-700"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-md border border-slate-700 bg-navy-800 px-3 py-1.5 text-slate-200 disabled:opacity-40 hover:bg-navy-700"
        >
          Next
        </button>
      </div>
    </div>
  );
}
