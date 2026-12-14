import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  acknowledgeSecurityAlarm,
  getScreenshotUrl,
  getSecurityAlarm,
  resolveSecurityAlarm,
} from "../api/endpoints";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { useToast } from "../components/common/ToastContext";
import { ScreenshotViewer } from "../components/events/ScreenshotViewer";

const OPERATOR_KEY = "ppe-alarm-operator";

function formatTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

function prettyCondition(value) {
  if (value == null || value === "") return "—";
  if (Array.isArray(value)) {
    return value.length ? value.map(prettyCondition).join(", ") : "—";
  }
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, item]) => `${prettyKey(key)}: ${prettyCondition(item)}`)
      .join(", ");
  }
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function prettyKey(key) {
  return String(key || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusTone(status) {
  const key = String(status || "").toLowerCase();
  if (key === "open") return "danger";
  if (key === "acknowledged") return "warn";
  if (key === "resolved") return "ok";
  return "muted";
}

function StatusPill({ status }) {
  const tone = statusTone(status);
  const classes =
    tone === "danger"
      ? "bg-danger-soft text-danger ring-danger/25"
      : tone === "warn"
        ? "bg-warn-soft text-warn ring-warn/25"
        : tone === "ok"
          ? "bg-ok-soft text-ok ring-ok/25"
          : "bg-elevated text-muted ring-line";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[0.72rem] font-semibold capitalize ring-1 ${classes}`}
    >
      {status || "unknown"}
    </span>
  );
}

export default function SecurityAlarmDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [alarm, setAlarm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [operator, setOperator] = useState(
    () => localStorage.getItem(OPERATOR_KEY) || "Operator"
  );
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getSecurityAlarm(id);
      setAlarm(data);
    } catch (err) {
      setError(err.message || "Alarm not found");
      setAlarm(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function onAcknowledge() {
    const label = String(operator || "").trim();
    if (!label) {
      toast.error("Enter an operator name before acknowledging");
      return;
    }
    setBusy("ack");
    try {
      localStorage.setItem(OPERATOR_KEY, label);
      const updated = await acknowledgeSecurityAlarm(id, label);
      setAlarm(updated);
      toast.success("Alarm acknowledged");
    } catch (err) {
      toast.error(err.message || "Could not acknowledge alarm");
    } finally {
      setBusy(null);
    }
  }

  async function onResolve() {
    const label = String(operator || "").trim();
    if (!label) {
      toast.error("Enter an operator name before resolving");
      return;
    }
    setBusy("resolve");
    try {
      localStorage.setItem(OPERATOR_KEY, label);
      const updated = await resolveSecurityAlarm(id, {
        resolvedBy: label,
        resolutionNotes: notes,
      });
      setAlarm(updated);
      toast.success("Alarm resolved");
    } catch (err) {
      toast.error(err.message || "Could not resolve alarm");
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <LoadingState label="Loading alarm…" />;

  if (error || !alarm) {
    return (
      <div className="flex w-full flex-col gap-3">
        <BackLink />
        <ErrorState title="Alarm not found" message={error || `No alarm with ID ${id}`} onRetry={load} />
      </div>
    );
  }

  const tone = statusTone(alarm.status);
  const canAcknowledge = String(alarm.status || "").toLowerCase() === "open";
  const canResolve = ["open", "acknowledged"].includes(
    String(alarm.status || "").toLowerCase()
  );
  const screenshotSrc = getScreenshotUrl(alarm.screenshot_url);

  const facts = [
    { label: "Event type", value: alarm.event_type || "—" },
    { label: "Person ID", value: alarm.person_id ?? "—" },
    { label: "Camera", value: alarm.camera_id || "Unassigned" },
    { label: "Violation", value: alarm.violation || "—" },
    { label: "Conditions", value: prettyCondition(alarm.alarm_conditions) },
    { label: "Created", value: formatTimestamp(alarm.timestamp) },
  ];

  const lifecycle = [
    {
      label: "Acknowledged",
      at: alarm.acknowledged_at,
      by: alarm.acknowledged_by,
    },
    {
      label: "Resolved",
      at: alarm.resolved_at,
      by: alarm.resolved_by,
      notes: alarm.resolution_notes,
    },
  ];

  return (
    <div className="ui-page animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex h-9 items-center rounded-lg border border-line bg-panel px-3 text-sm font-semibold text-ink hover:bg-elevated"
          >
            Refresh
          </button>
          <span className="rounded-lg border border-line bg-panel px-2.5 py-1 font-mono text-xs font-semibold text-muted">
            #{alarm.id}
          </span>
          <StatusPill status={alarm.status} />
        </div>
      </div>

      <section
        className={`relative overflow-hidden ui-card ${
          tone === "danger"
            ? "border-danger/25"
            : tone === "warn"
              ? "border-warn/25"
              : tone === "ok"
                ? "border-ok/25"
                : "border-line"
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 w-1.5 ${
            tone === "danger"
              ? "bg-danger"
              : tone === "warn"
                ? "bg-warn"
                : tone === "ok"
                  ? "bg-ok"
                  : "bg-accent"
          }`}
        />
        <div className="flex flex-wrap items-start justify-between gap-3 pl-2">
          <div>
            <p className="m-0 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
              Security alarm
            </p>
            <h1 className="m-0 mt-1 text-base font-bold text-ink">
              {alarm.violation || "Security alarm"}
            </h1>
            <p className="m-0 mt-1 text-sm text-muted">
              {formatTimestamp(alarm.timestamp)}
              {alarm.camera_id ? ` · ${alarm.camera_id}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map((item) => (
            <div key={item.label} className="rounded-lg border border-line bg-elevated/50 px-2.5 py-2">
              <p className="m-0 text-[0.68rem] font-semibold tracking-[0.08em] text-dim uppercase">
                {item.label}
              </p>
              <p className="m-0 mt-1 text-sm font-semibold text-ink break-words">{item.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)]">
        <article className="ui-card">
          <h2 className="m-0 text-sm font-semibold text-ink">Screenshot</h2>
          <p className="m-0 mt-0.5 mb-3 text-xs text-muted">Captured at alarm creation</p>
          <ScreenshotViewer src={screenshotSrc} alt={`Security alarm ${alarm.id}`} />
        </article>

        <div className="flex flex-col gap-3">
          <article className="ui-card">
            <h2 className="m-0 text-sm font-semibold text-ink">Lifecycle</h2>
            <ul className="mt-3 m-0 flex list-none flex-col gap-3 p-0">
              <li className="rounded-lg border border-line bg-elevated/40 px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="m-0 text-sm font-semibold text-ink">Created</p>
                  <span className="text-xs text-muted">{formatTimestamp(alarm.timestamp)}</span>
                </div>
                <p className="m-0 mt-1 text-xs text-muted">Alarm opened by the detection pipeline</p>
              </li>
              {lifecycle.map((item) => (
                <li key={item.label} className="rounded-lg border border-line bg-elevated/40 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="m-0 text-sm font-semibold text-ink">{item.label}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[0.68rem] font-semibold ${
                        item.at ? "bg-ok-soft text-ok" : "bg-elevated text-muted"
                      }`}
                    >
                      {item.at ? formatTimestamp(item.at) : "Pending"}
                    </span>
                  </div>
                  <p className="m-0 mt-1 text-xs text-muted">
                    {item.by ? `By ${item.by}` : "No operator recorded"}
                  </p>
                  {item.notes ? (
                    <p className="m-0 mt-2 rounded-lg bg-panel px-2.5 py-2 text-sm text-ink">
                      {item.notes}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </article>

          <article className="ui-card">
            <h2 className="m-0 text-sm font-semibold text-ink">Actions</h2>
            <p className="m-0 mt-0.5 text-xs text-muted">
              Acknowledge open alarms, then resolve with optional notes
            </p>

            <label className="mt-4 flex flex-col gap-1.5">
              <span className="text-[0.7rem] font-semibold tracking-[0.08em] text-muted uppercase">
                Operator
              </span>
              <input
                value={operator}
                onChange={(event) => setOperator(event.target.value)}
                placeholder="Operator name"
                className="h-8 rounded-lg border border-line bg-panel px-2.5 text-xs text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="mt-3 flex flex-col gap-1.5">
              <span className="text-[0.7rem] font-semibold tracking-[0.08em] text-muted uppercase">
                Resolution notes
              </span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                placeholder="Reviewed and resolved"
                className="rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </label>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canAcknowledge || Boolean(busy)}
                onClick={onAcknowledge}
                className="inline-flex h-8 items-center rounded-xl border border-warn bg-warn-soft px-3 text-sm font-semibold text-warn disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === "ack" ? "Acknowledging…" : "Acknowledge"}
              </button>
              <button
                type="button"
                disabled={!canResolve || Boolean(busy)}
                onClick={onResolve}
                className="inline-flex h-8 items-center rounded-xl bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === "resolve" ? "Resolving…" : "Resolve"}
              </button>
            </div>

            {!canAcknowledge && !canResolve ? (
              <p className="m-0 mt-3 text-xs text-muted">
                This alarm is already closed. Actions are available for open or acknowledged
                alarms.
              </p>
            ) : null}
          </article>
        </div>
      </section>
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/alarms"
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
    >
      <span aria-hidden="true">←</span>
      Back to Security Alarms
    </Link>
  );
}
