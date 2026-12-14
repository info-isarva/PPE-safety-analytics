import { Link } from "react-router-dom";

function isToday(timestamp) {
  if (!timestamp) return false;
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function isPpe(type) {
  return type === "PPE_VIOLATION";
}

function isZone(type) {
  return type === "RESTRICTED_ZONE" || type === "ZONE_VIOLATION";
}

function isActiveJob(status) {
  return status === "processing" || status === "queued";
}

/** Today’s violations · PPE vs Zone · Active video jobs */
export function TodayOpsCards({ events = [], jobs = [], jobsLoading = false }) {
  const todayEvents = events.filter((e) => isToday(e.timestamp));
  const todayCount = todayEvents.length;
  const ppeToday = todayEvents.filter((e) => isPpe(e.event_type)).length;
  const zoneToday = todayEvents.filter((e) => isZone(e.event_type)).length;
  const splitTotal = ppeToday + zoneToday;
  const ppePct = splitTotal ? Math.round((ppeToday / splitTotal) * 100) : 0;
  const zonePct = splitTotal ? 100 - ppePct : 0;

  const activeJobs = jobs.filter((j) => isActiveJob(j.status));
  const activeCount = activeJobs.length;
  const topJob = activeJobs[0];

  return (
    <section className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
      <article className="ui-card">
        <p className="ui-label">Today’s violations</p>
        <p className="ui-metric-value text-danger">{todayCount}</p>
        <p className="ui-section-sub">Since midnight</p>
      </article>

      <article className="ui-card">
        <p className="ui-label">PPE vs Zone today</p>
        <div className="mt-1.5 flex items-end gap-4">
          <div>
            <p className="m-0 text-lg font-bold tabular-nums text-danger">{ppeToday}</p>
            <p className="m-0 text-[0.65rem] font-medium text-muted">PPE</p>
          </div>
          <div>
            <p className="m-0 text-lg font-bold tabular-nums text-warn">{zoneToday}</p>
            <p className="m-0 text-[0.65rem] font-medium text-muted">Zone</p>
          </div>
        </div>
        <div className="mt-2 flex h-1 overflow-hidden rounded-full bg-line">
          {splitTotal === 0 ? (
            <div className="h-full w-full bg-line" />
          ) : (
            <>
              <div
                className="h-full bg-danger transition-all duration-500"
                style={{ width: `${ppePct}%` }}
                title={`PPE ${ppePct}%`}
              />
              <div
                className="h-full bg-warn transition-all duration-500"
                style={{ width: `${zonePct}%` }}
                title={`Zone ${zonePct}%`}
              />
            </>
          )}
        </div>
      </article>

      <article className="ui-card">
        <div className="flex items-start justify-between gap-2">
          <p className="ui-label">Active video jobs</p>
          <Link to="/live" className="shrink-0 text-xs font-semibold text-accent hover:underline">
            Open Live
          </Link>
        </div>
        <p className={`ui-metric-value ${activeCount > 0 ? "text-accent" : "text-ink"}`}>
          {jobsLoading && jobs.length === 0 ? "…" : activeCount}
        </p>
        {topJob ? (
          <p className="ui-section-sub truncate">
            {topJob.filename} · {topJob.status}
            {topJob.status === "processing"
              ? ` · ${Math.round(Number(topJob.progress) || 0)}%`
              : ""}
          </p>
        ) : (
          <p className="ui-section-sub">
            {jobsLoading ? "Checking jobs…" : "No queued or processing uploads"}
          </p>
        )}
      </article>
    </section>
  );
}
