import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getCameras,
  getSecurityAlarmOverview,
  getSecurityAlarmStatsByCamera,
  getSecurityAlarmTrends,
  getSecurityAlarms,
} from "../api/endpoints";
import { DatePickerField } from "../components/common/DatePickerField";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { Pagination } from "../components/common/Pagination";
import { useTheme } from "../theme/ThemeContext";

const STATUS_OPTIONS = [
  { id: "all", label: "All statuses" },
  { id: "open", label: "Open" },
  { id: "acknowledged", label: "Acknowledged" },
  { id: "resolved", label: "Resolved" },
  { id: "legacy", label: "Legacy" },
];

const CONDITION_OPTIONS = [
  { id: "all", label: "All conditions" },
  { id: "no_hardhat", label: "No Hardhat" },
  { id: "no_mask", label: "No Mask" },
  { id: "no_safety_vest", label: "No Safety Vest" },
  { id: "restricted_zone", label: "Restricted Zone" },
];

const RANGE_OPTIONS = [
  { id: "7d", label: "Last 7 days", days: 7 },
  { id: "30d", label: "Last 30 days", days: 30 },
  { id: "90d", label: "Last 90 days", days: 90 },
  { id: "custom", label: "Custom" },
];

function isoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function rangeDates(rangeId) {
  const end = new Date();
  const start = new Date();
  const option = RANGE_OPTIONS.find((item) => item.id === rangeId);
  const days = option?.days || 7;
  start.setDate(end.getDate() - (days - 1));
  return { start_date: isoDate(start), end_date: isoDate(end) };
}

function formatTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDayLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function prettyCondition(key) {
  return String(key || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function cameraLabel(cameraId, cameras) {
  if (!cameraId) return "Unassigned";
  const match = cameras.find((item) => item.id === cameraId || item.camera_id === cameraId);
  return match?.name ? `${match.name}` : cameraId;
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
      ? "bg-danger-soft text-danger ring-danger/20"
      : tone === "warn"
        ? "bg-warn-soft text-warn ring-warn/20"
        : tone === "ok"
          ? "bg-ok-soft text-ok ring-ok/20"
          : "bg-elevated text-muted ring-line";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[0.7rem] font-semibold capitalize ring-1 ${classes}`}
    >
      {status || "unknown"}
    </span>
  );
}

function MetricCard({ label, value, tone = "default", hint }) {
  const valueClass =
    tone === "danger"
      ? "text-danger"
      : tone === "warn"
        ? "text-warn"
        : tone === "ok"
          ? "text-ok"
          : tone === "accent"
            ? "text-accent"
            : "text-ink";
  const iconClass =
    tone === "danger"
      ? "bg-danger-soft text-danger"
      : tone === "warn"
        ? "bg-warn-soft text-warn"
        : tone === "ok"
          ? "bg-ok-soft text-ok"
          : "bg-accent-soft text-accent";

  return (
    <article className="rounded-2xl border border-line bg-panel p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-sm font-medium text-muted">{label}</p>
          <p className={`mt-1 m-0 text-3xl font-bold tracking-tight tabular-nums ${valueClass}`}>
            {value}
          </p>
          {hint ? <p className="mt-1 m-0 text-xs text-dim">{hint}</p> : null}
        </div>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${iconClass}`}>
          <BellIcon />
        </span>
      </div>
    </article>
  );
}

function readCssVar(name, fallback) {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export default function SecurityAlarms() {
  const { theme } = useTheme();
  const initial = rangeDates("7d");
  const [range, setRange] = useState("7d");
  const [startDate, setStartDate] = useState(initial.start_date);
  const [endDate, setEndDate] = useState(initial.end_date);
  const [draftStart, setDraftStart] = useState(initial.start_date);
  const [draftEnd, setDraftEnd] = useState(initial.end_date);
  const [cameraId, setCameraId] = useState("");
  const [condition, setCondition] = useState("all");
  const [status, setStatus] = useState("all");
  const [trendPeriod, setTrendPeriod] = useState("daily");
  const [cameras, setCameras] = useState([]);
  const [overview, setOverview] = useState(null);
  const [history, setHistory] = useState({ items: [], total: 0, pages: 1 });
  const [cameraStats, setCameraStats] = useState([]);
  const [trends, setTrends] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getCameras()
      .then((list) => setCameras(Array.isArray(list) ? list : []))
      .catch(() => setCameras([]));
  }, []);

  const filters = useMemo(
    () => ({
      start_date: startDate,
      end_date: endDate,
      camera_id: cameraId || undefined,
      condition: condition === "all" ? undefined : condition,
      status: status === "all" ? undefined : status,
    }),
    [startDate, endDate, cameraId, condition, status]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    try {
      const [overviewData, historyData, statsData, trendData] = await Promise.all([
        getSecurityAlarmOverview(filters, { signal: controller.signal }),
        getSecurityAlarms(
          { ...filters, page, page_size: pageSize },
          { signal: controller.signal }
        ),
        getSecurityAlarmStatsByCamera(filters, { signal: controller.signal }),
        getSecurityAlarmTrends(
          { ...filters, period: trendPeriod },
          { signal: controller.signal }
        ),
      ]);
      setOverview(overviewData || null);
      setHistory({
        items: Array.isArray(historyData?.items) ? historyData.items : [],
        total: Number(historyData?.total) || 0,
        pages: Number(historyData?.pages) || 1,
        page: Number(historyData?.page) || page,
        page_size: Number(historyData?.page_size) || pageSize,
      });
      setCameraStats(Array.isArray(statsData?.items) ? statsData.items : []);
      setTrends(Array.isArray(trendData?.items) ? trendData.items : []);
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(err.message || "Could not load security alarms");
      setOverview(null);
      setHistory({ items: [], total: 0, pages: 1 });
      setCameraStats([]);
      setTrends([]);
    } finally {
      setLoading(false);
    }
  }, [filters, page, pageSize, trendPeriod]);

  useEffect(() => {
    load();
  }, [load]);

  function selectRange(next) {
    setRange(next);
    if (next === "custom") return;
    const dates = rangeDates(next);
    setStartDate(dates.start_date);
    setEndDate(dates.end_date);
    setDraftStart(dates.start_date);
    setDraftEnd(dates.end_date);
    setPage(1);
  }

  function applyFilters() {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    setRange("custom");
    setPage(1);
  }

  function resetFilters() {
    const dates = rangeDates("7d");
    setRange("7d");
    setStartDate(dates.start_date);
    setEndDate(dates.end_date);
    setDraftStart(dates.start_date);
    setDraftEnd(dates.end_date);
    setCameraId("");
    setCondition("all");
    setStatus("all");
    setPage(1);
  }

  const byStatus = overview?.by_status || {};
  const byCondition = overview?.by_condition || {};
  const conditionRows = Object.entries(byCondition)
    .map(([key, count]) => ({ key, label: prettyCondition(key), count: Number(count) || 0 }))
    .sort((a, b) => b.count - a.count);

  const trendRows = trends.map((item) => ({
    label: formatDayLabel(item.period_start),
    count: Number(item.count) || 0,
  }));

  const cameraChartRows = cameraStats
    .map((item) => ({
      camera: cameraLabel(item.camera_id, cameras),
      total: Number(item.total) || 0,
      open: Number(item.open) || 0,
      acknowledged: Number(item.acknowledged) || 0,
      resolved: Number(item.resolved) || 0,
      legacy: Number(item.legacy) || 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  const grid = readCssVar("--theme-chart-grid", "#e5eaf2");
  const tick = readCssVar("--theme-chart-tick", "#64748b");
  const tipBg = readCssVar("--theme-chart-tooltip-bg", "#ffffff");
  const tipBorder = readCssVar("--theme-chart-tooltip-border", "#e5eaf2");
  const tipText = readCssVar("--theme-chart-tooltip-text", "#17233d");
  const accent = theme === "dark" ? "#38a8ff" : "#1677e8";

  return (
    <div className="flex w-full flex-col gap-4">
      <section className="rounded-2xl border border-line bg-panel p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">
                <ShieldAlarmIcon />
              </span>
              <div>
                <h2 className="m-0 text-lg font-bold text-ink">Security Alarms</h2>
                <p className="m-0 mt-0.5 text-sm text-muted">
                  Lifecycle overview, history, camera stats, and trends
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm font-semibold text-ink hover:bg-elevated"
          >
            Refresh
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {RANGE_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectRange(item.id)}
              className={`inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold ${
                range === item.id
                  ? "bg-accent text-white"
                  : "text-muted hover:bg-elevated hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <DatePickerField label="From" value={draftStart} onChange={setDraftStart} maxDate={draftEnd} />
          <DatePickerField label="To" value={draftEnd} onChange={setDraftEnd} minDate={draftStart} />
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[0.7rem] font-semibold tracking-[0.08em] text-muted uppercase">
              Camera
            </span>
            <select
              value={cameraId}
              onChange={(event) => {
                setCameraId(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-line bg-panel px-3 text-sm text-ink outline-none focus:border-accent"
            >
              <option value="">All cameras</option>
              {cameras.map((camera) => (
                <option key={camera.id} value={camera.id}>
                  {camera.name || camera.id}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[0.7rem] font-semibold tracking-[0.08em] text-muted uppercase">
              Condition
            </span>
            <select
              value={condition}
              onChange={(event) => {
                setCondition(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-line bg-panel px-3 text-sm text-ink outline-none focus:border-accent"
            >
              {CONDITION_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[0.7rem] font-semibold tracking-[0.08em] text-muted uppercase">
              Status
            </span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-line bg-panel px-3 text-sm text-ink outline-none focus:border-accent"
            >
              {STATUS_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={applyFilters}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-line px-3 text-sm font-semibold text-muted hover:bg-elevated hover:text-ink"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {loading ? (
        <LoadingState label="Loading security alarms…" />
      ) : error ? (
        <ErrorState title="Could not load security alarms" message={error} onRetry={load} />
      ) : (
        <>
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard label="Total alarms" value={overview?.total ?? 0} tone="accent" />
            <MetricCard label="Open" value={byStatus.open ?? 0} tone="danger" />
            <MetricCard label="Acknowledged" value={byStatus.acknowledged ?? 0} tone="warn" />
            <MetricCard label="Resolved" value={byStatus.resolved ?? 0} tone="ok" />
            <MetricCard label="Legacy" value={byStatus.legacy ?? 0} hint="Older imported alarms" />
          </section>

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <article className="rounded-2xl border border-line bg-panel p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="m-0 text-sm font-semibold text-ink">Alarm trend</h3>
                  <p className="m-0 mt-0.5 text-xs text-muted">
                    {trendPeriod === "weekly" ? "Weekly" : "Daily"} counts for the selected filters
                  </p>
                </div>
                <div className="flex rounded-lg border border-line p-0.5">
                  {["daily", "weekly"].map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTrendPeriod(item)}
                      className={`h-8 rounded-md px-3 text-xs font-semibold capitalize ${
                        trendPeriod === item
                          ? "bg-accent text-white"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-56">
                {trendRows.length === 0 ? (
                  <p className="m-0 pt-16 text-center text-sm text-muted">No trend points for these filters.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: tick, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: tick, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip
                        contentStyle={{
                          background: tipBg,
                          border: `1px solid ${tipBorder}`,
                          borderRadius: 12,
                          color: tipText,
                        }}
                      />
                      <Area type="monotone" dataKey="count" stroke={accent} fill={accent} fillOpacity={0.18} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </article>

            <article className="rounded-2xl border border-line bg-panel p-4 shadow-sm sm:p-5">
              <h3 className="m-0 text-sm font-semibold text-ink">By camera</h3>
              <p className="m-0 mt-0.5 mb-3 text-xs text-muted">Top cameras by alarm volume</p>
              <div className="h-56">
                {cameraChartRows.length === 0 ? (
                  <p className="m-0 pt-16 text-center text-sm text-muted">No camera statistics for these filters.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cameraChartRows} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                      <XAxis
                        dataKey="camera"
                        tick={{ fill: tick, fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                        angle={-18}
                        textAnchor="end"
                        height={48}
                      />
                      <YAxis allowDecimals={false} tick={{ fill: tick, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip
                        contentStyle={{
                          background: tipBg,
                          border: `1px solid ${tipBorder}`,
                          borderRadius: 12,
                          color: tipText,
                        }}
                      />
                      <Bar dataKey="total" fill={accent} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </article>
          </section>

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
            <article className="rounded-2xl border border-line bg-panel p-4 shadow-sm sm:p-5">
              <h3 className="m-0 text-sm font-semibold text-ink">By condition</h3>
              <p className="m-0 mt-0.5 mb-3 text-xs text-muted">Condition-wise alarm counts</p>
              {conditionRows.length === 0 ? (
                <p className="m-0 text-sm text-muted">No condition breakdown returned.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {conditionRows.map((row) => {
                    const max = Math.max(1, ...conditionRows.map((item) => item.count));
                    return (
                      <li key={row.key}>
                        <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                          <span className="truncate font-semibold text-ink">{row.label}</span>
                          <span className="font-bold text-muted">{row.count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-elevated">
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{ width: `${Math.max(6, (row.count / max) * 100)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>

            <article className="overflow-hidden rounded-2xl border border-line bg-panel shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <h3 className="m-0 text-sm font-semibold text-ink">Alarm history</h3>
                  <p className="m-0 mt-0.5 text-xs text-muted">
                    Paginated records from GET /security-alarms
                  </p>
                </div>
                <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                  {history.total} total
                </span>
              </div>

              {history.items.length === 0 ? (
                <div className="p-4">
                  <EmptyState title="No alarms" message="No security alarms match these filters." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#0f2a4a] text-left text-[0.68rem] font-semibold tracking-wide text-white uppercase">
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Violation</th>
                        <th className="px-4 py-3">Camera</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.items.map((item) => (
                        <tr key={item.id} className="hover:bg-elevated/60">
                          <td className="border-b border-line px-4 py-3 font-mono text-xs text-muted">
                            #{item.id}
                          </td>
                          <td className="border-b border-line px-4 py-3 font-semibold text-ink">
                            {item.violation || "—"}
                          </td>
                          <td className="border-b border-line px-4 py-3 text-ink">
                            {cameraLabel(item.camera_id, cameras)}
                          </td>
                          <td className="border-b border-line px-4 py-3">
                            <StatusPill status={item.status} />
                          </td>
                          <td className="border-b border-line px-4 py-3 text-muted">
                            {formatTimestamp(item.timestamp)}
                          </td>
                          <td className="border-b border-line px-4 py-3">
                            <Link
                              to={`/alarms/${item.id}`}
                              className="inline-flex h-8 items-center rounded-lg border border-accent bg-accent-soft px-2.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white"
                            >
                              Open
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-line px-4 py-3">
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={history.total}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                />
              </div>
            </article>
          </section>

          <section className="overflow-hidden rounded-2xl border border-line bg-panel shadow-sm">
            <div className="border-b border-line px-4 py-3">
              <h3 className="m-0 text-sm font-semibold text-ink">Camera status breakdown</h3>
              <p className="m-0 mt-0.5 text-xs text-muted">
                Open, acknowledged, resolved, and legacy counts per camera
              </p>
            </div>
            {cameraStats.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No camera stats" message="No camera-wise statistics for these filters." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#0f2a4a] text-left text-[0.68rem] font-semibold tracking-wide text-white uppercase">
                      <th className="px-4 py-3">Camera</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Open</th>
                      <th className="px-4 py-3">Acknowledged</th>
                      <th className="px-4 py-3">Resolved</th>
                      <th className="px-4 py-3">Legacy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cameraStats.map((item) => (
                      <tr key={item.camera_id || "unassigned"} className="hover:bg-elevated/60">
                        <td className="border-b border-line px-4 py-3 font-semibold text-ink">
                          {cameraLabel(item.camera_id, cameras)}
                          <div className="mt-0.5 font-mono text-[0.7rem] font-normal text-dim">
                            {item.camera_id || "Unassigned"}
                          </div>
                        </td>
                        <td className="border-b border-line px-4 py-3 tabular-nums font-semibold text-ink">
                          {item.total ?? 0}
                        </td>
                        <td className="border-b border-line px-4 py-3 tabular-nums text-danger">
                          {item.open ?? 0}
                        </td>
                        <td className="border-b border-line px-4 py-3 tabular-nums text-warn">
                          {item.acknowledged ?? 0}
                        </td>
                        <td className="border-b border-line px-4 py-3 tabular-nums text-ok">
                          {item.resolved ?? 0}
                        </td>
                        <td className="border-b border-line px-4 py-3 tabular-nums text-muted">
                          {item.legacy ?? 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function BellIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z" strokeLinejoin="round" />
      <path d="M10 18a2 2 0 0 0 4 0" strokeLinecap="round" />
    </svg>
  );
}

function ShieldAlarmIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3 5 6v5c0 4.5 2.8 7.4 7 9 4.2-1.6 7-4.5 7-9V6l-7-3Z" strokeLinejoin="round" />
      <path d="M12 8v4" strokeLinecap="round" />
      <circle cx="12" cy="15" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}
