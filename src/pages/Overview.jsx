import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getActiveModel,
  getDashboardStats,
  getEvents,
  getVideoJobs,
} from "../api/endpoints";
import { SummaryMetricCard } from "../components/kpi/SummaryMetricCard";
import { LiveFeedCard } from "../components/dashboard/LiveFeedCard";
import { RecentIncidentsList } from "../components/dashboard/RecentIncidentsList";
import { TodayOpsCards } from "../components/dashboard/TodayOpsCards";
import { EventsTrendChart } from "../components/dashboard/EventsTrendChart";
import { PpeDonutChart } from "../components/dashboard/PpeDonutChart";
import { EventTypeBreakdown } from "../components/dashboard/EventTypeBreakdown";
import { LoadingState } from "../components/common/LoadingState";
import { ErrorState } from "../components/common/ErrorState";
import { IconAlert, IconCheck, IconRefresh, IconUsers } from "../components/common/Icons";
import { useLiveEventFeed } from "../hooks/useLiveEventFeed";
import { normalizeJobsList } from "../components/dashboard/jobHistory";

const REFRESH_MS = 30000;

function PpeClassIcon({ name }) {
  const key = String(name || "").toLowerCase();
  if (key.includes("mask")) {
    return (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 11c2-4 5-6 8-6s6 2 8 6" strokeLinecap="round" />
        <path d="M4 11v2c0 3 3.5 5 8 5s8-2 8-5v-2" strokeLinejoin="round" />
        <path d="M9 14h6" strokeLinecap="round" />
      </svg>
    );
  }
  if (key.includes("vest")) {
    return (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M8 4h8l2 4v12H6V8l2-4Z" strokeLinejoin="round" />
        <path d="M9 10h6M9 14h6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M5 14h14v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3Z" strokeLinejoin="round" />
      <path d="M8 14V9a4 4 0 0 1 8 0v5" strokeLinecap="round" />
    </svg>
  );
}

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [activeModel, setActiveModel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadJobs = useCallback(async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const data = await getVideoJobs({ signal: controller.signal });
      setJobs(normalizeJobsList(data));
    } catch {
      /* keep previous jobs; /video/jobs can hang under load */
    } finally {
      window.clearTimeout(timeoutId);
      setJobsLoading(false);
    }
  }, []);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      setError(null);
      try {
        const [dashboard, allEvents, model] = await Promise.all([
          getDashboardStats(),
          getEvents(),
          getActiveModel().catch(() => null),
        ]);
        setStats(dashboard);
        setActiveModel(model);
        const list = Array.isArray(allEvents) ? allEvents : [];
        const sorted = [...list].sort(
          (a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)
        );
        setEvents(sorted);
        await loadJobs();
      } catch (err) {
        setError(err.message || "Failed to load dashboard data");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [loadJobs]
  );

  useEffect(() => {
    load(false);
    const id = setInterval(() => load(false), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  useLiveEventFeed(setEvents, {
    onEvent: () => {
      getDashboardStats()
        .then((dashboard) => setStats(dashboard))
        .catch(() => {});
    },
  });

  if (loading && !stats) {
    return <LoadingState label="Loading dashboard…" />;
  }

  if (error && !stats) {
    return (
      <ErrorState
        title="Could not load dashboard"
        message={error}
        onRetry={() => {
          setLoading(true);
          load(false);
        }}
      />
    );
  }

  const compliance = Number(stats?.compliance_rate ?? 0);
  const distribution = stats?.ppe_distribution || {};

  return (
    <div className="ui-page">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-xs text-muted">Live workplace safety overview</p>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          className="ui-btn-secondary"
        >
          <IconRefresh
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-accent" : ""}`}
          />
          Refresh
        </button>
      </div>

      {error ? (
        <p className="m-0 rounded-lg bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
          Last refresh failed: {error}
        </p>
      ) : null}

      <section className="ui-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="ui-label">Active model</p>
            <p className="m-0 mt-1 text-sm font-bold text-ink">
              {activeModel?.name || "No active model"}
            </p>
            <p className="ui-section-sub">
              {activeModel
                ? `Status: Active · ID ${activeModel.id}`
                : "Activate the default model or a trained model on Models"}
            </p>
          </div>
          <Link to="/models" className="ui-btn-soft">
            Manage models
          </Link>
        </div>
      </section>

      <section className="stagger-children grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryMetricCard
          label="Compliance Rate"
          value={`${compliance.toFixed(2)}%`}
          tone="ok"
          progress={compliance}
        />
        <SummaryMetricCard
          label="Compliant Workers"
          value={stats?.compliant_workers ?? "—"}
          tone="ok"
          icon={<IconCheck className="h-4 w-4" />}
        />
        <SummaryMetricCard
          label="Total Workers"
          value={stats?.total_workers ?? "—"}
          tone="info"
          icon={<IconUsers className="h-4 w-4" />}
        />
        <SummaryMetricCard
          label="Total Violations"
          value={stats?.total_violations ?? "—"}
          tone="danger"
          icon={<IconAlert className="h-4 w-4" />}
        />
      </section>

      <TodayOpsCards events={events} jobs={jobs} jobsLoading={jobsLoading} />

      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {Object.entries(distribution).map(([name, value]) => (
          <article key={name} className="ui-card flex items-center gap-2.5">
            <span className="ui-icon-box bg-accent-soft text-accent">
              <PpeClassIcon name={name} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="ui-label">{name}</p>
              <p className="ui-metric-value text-ink">
                {Number(value).toFixed(2)}%
              </p>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-500"
                  style={{ width: `${Math.min(100, Number(value) || 0)}%` }}
                />
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="grid grid-cols-1 items-start gap-2.5 xl:grid-cols-[1.7fr_1fr]">
        <LiveFeedCard />
        <RecentIncidentsList events={events} />
      </section>

      <section className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
        <EventsTrendChart events={events} />
        <PpeDonutChart distribution={distribution} />
        <EventTypeBreakdown events={events} />
      </section>
    </div>
  );
}
