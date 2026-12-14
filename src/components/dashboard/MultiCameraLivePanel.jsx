import { useMemo, useState } from "react";
import {
  getJobStreamUrl,
  normalizeCameraBatchResult,
  startAllCameras,
  stopAllCameras,
} from "../../api/endpoints";
import { useCameraSources } from "../../cameras/CameraSourcesContext";
import { useToast } from "../common/ToastContext";
import { MjpegStreamPlayer } from "./MjpegStreamPlayer";

function feedKey(item) {
  return item.camera_id || item.job_id || item.stream_url;
}

function isPlayable(item) {
  if (!item?.stream_url) return false;
  const s = String(item.status || "").toLowerCase();
  return (
    s === "starting" ||
    s === "processing" ||
    s === "running" ||
    s === "already_running" ||
    !s
  );
}

export function MultiCameraLivePanel() {
  const toast = useToast();
  const { refreshCameras, patchLocalCamera } = useCameraSources();
  const [busy, setBusy] = useState(false);
  const [feeds, setFeeds] = useState([]);
  const [summary, setSummary] = useState(null);

  const playable = useMemo(() => feeds.filter(isPlayable), [feeds]);

  function applyLocalPatches(results, { clearing = false } = {}) {
    for (const raw of results || []) {
      const row = normalizeCameraBatchResult(raw);
      if (!row?.camera_id) continue;
      if (clearing) {
        patchLocalCamera(row.camera_id, {
          status: row.status || "stopping",
          job_id: null,
          stream_url: null,
        });
      } else {
        patchLocalCamera(row.camera_id, {
          status: row.status || "starting",
          job_id: row.job_id ?? null,
          stream_url: row.stream_url ?? null,
        });
      }
    }
  }

  async function handleStartAll() {
    setBusy(true);
    try {
      const data = await startAllCameras();
      const results = (Array.isArray(data?.results) ? data.results : [])
        .map(normalizeCameraBatchResult)
        .filter(Boolean);
      setFeeds(results);
      setSummary({
        kind: "start",
        started: Number(data?.started ?? 0),
        already_running: Number(data?.already_running ?? 0),
        skipped: Number(data?.skipped ?? 0),
        failed: Number(data?.failed ?? 0),
      });
      applyLocalPatches(results);
      toast.success(
        `Start all · ${data?.started ?? 0} starting · ${data?.already_running ?? 0} already running`
      );
      refreshCameras().catch(() => {});
    } catch (err) {
      toast.error(err.message || "Could not start all cameras");
    } finally {
      setBusy(false);
    }
  }

  async function handleStopAll() {
    setBusy(true);
    try {
      const data = await stopAllCameras();
      const results = (Array.isArray(data?.results) ? data.results : [])
        .map(normalizeCameraBatchResult)
        .filter(Boolean);
      setFeeds((prev) =>
        prev.map((f) => {
          const match = results.find((r) => r.camera_id === f.camera_id);
          if (!match) {
            return { ...f, status: "stopping", stream_url: null };
          }
          return {
            ...f,
            ...match,
            stream_url: null,
          };
        })
      );
      setSummary({
        kind: "stop",
        status: data?.status || "stopping",
        requested: Number(data?.requested ?? 0),
        already_stopped: Number(data?.already_stopped ?? 0),
        failed: Number(data?.failed ?? 0),
      });
      applyLocalPatches(results, { clearing: true });
      toast.info(
        data?.status === "already_stopped"
          ? "All cameras already stopped"
          : `Stop all requested · ${data?.requested ?? 0} cameras`
      );
      refreshCameras().catch(() => {});
    } catch (err) {
      toast.error(err.message || "Could not stop all cameras");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ui-card-flush">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <div className="min-w-0">
          <h2 className="ui-section-title">All cameras</h2>
          <p className="ui-section-sub">
            Start enabled cameras and watch each AI stream
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleStartAll}
            className="ui-btn-primary"
          >
            {busy ? "Working…" : "Start all"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleStopAll}
            className="ui-btn border border-danger/30 bg-danger-soft text-danger hover:opacity-90"
          >
            Stop all
          </button>
        </div>
      </div>

      {summary ? (
        <p className="m-0 border-b border-line bg-elevated/40 px-3 py-1.5 text-[0.7rem] text-muted">
          {summary.kind === "start"
            ? `${summary.started} starting · ${summary.already_running} already running · ${summary.skipped} skipped · ${summary.failed} failed`
            : `Stop ${summary.status} · ${summary.requested} requested · ${summary.already_stopped} already stopped · ${summary.failed} failed`}
        </p>
      ) : null}

      {playable.length === 0 ? (
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
            <GridIcon />
          </span>
          <div className="min-w-0">
            <p className="m-0 text-xs font-semibold text-ink">No live streams</p>
            <p className="m-0 text-[0.7rem] text-muted">
              Click Start all to open each camera’s AI feed.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2 xl:grid-cols-3">
          {playable.map((item) => {
            const url = getJobStreamUrl(item.stream_url);
            return (
              <article
                key={feedKey(item)}
                className="overflow-hidden rounded-lg border border-line bg-elevated/30"
              >
                <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-1.5">
                  <div className="min-w-0">
                    <p className="m-0 truncate text-xs font-bold text-ink">
                      {item.camera_name || item.camera_id || "Camera"}
                    </p>
                    <p className="m-0 truncate font-mono text-[0.62rem] text-dim">
                      {item.job_id || item.stream_url}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[0.62rem] font-semibold capitalize text-accent">
                    {item.status || "live"}
                  </span>
                </div>
                <div className="relative aspect-video bg-black">
                  {url ? (
                    <MjpegStreamPlayer
                      url={url}
                      alt={item.camera_name || "Camera stream"}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <p className="m-0 grid h-full place-items-center text-xs text-white/70">
                      Missing stream_url
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {feeds.some((f) => f && !isPlayable(f)) ? (
        <ul className="m-0 list-none space-y-1 border-t border-line px-3 py-2.5">
          {feeds
            .filter((f) => f && !isPlayable(f))
            .map((f) => (
              <li key={feedKey(f)} className="text-xs text-muted">
                <span className="font-semibold text-ink">
                  {f.camera_name || f.camera_id}
                </span>
                {" · "}
                {f.status || "skipped"}
                {f.message ? ` — ${f.message}` : ""}
              </li>
            ))}
        </ul>
      ) : null}
    </section>
  );
}

function GridIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.2" />
      <rect x="14" y="3" width="7" height="7" rx="1.2" />
      <rect x="3" y="14" width="7" height="7" rx="1.2" />
      <rect x="14" y="14" width="7" height="7" rx="1.2" />
    </svg>
  );
}
