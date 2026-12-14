export function LoadingState({ label = "Loading…" }) {
  return (
    <div
      className="flex min-h-[120px] flex-col items-center justify-center gap-2.5 p-4 text-center text-muted animate-fade-in"
      role="status"
    >
      <div
        className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-accent"
        aria-hidden="true"
      />
      <p className="m-0 text-xs">{label}</p>
    </div>
  );
}
