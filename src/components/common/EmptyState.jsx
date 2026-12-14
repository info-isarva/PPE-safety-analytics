export function EmptyState({ title = "No data", message }) {
  return (
    <div className="flex min-h-[120px] flex-col items-center justify-center gap-1.5 p-4 text-center text-muted">
      <h3 className="m-0 text-sm font-semibold text-ink">{title}</h3>
      {message ? <p className="m-0 max-w-sm text-xs">{message}</p> : null}
    </div>
  );
}
