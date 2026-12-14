import { useEffect, useRef, useState } from "react";
import {
  getSecurityAlarmSettings,
  updateSecurityAlarmSettings,
} from "../api/endpoints";
import { useToast } from "../components/common/ToastContext";
import { useBrandLogos } from "../settings/BrandLogoContext";

function LogoSlot({
  title,
  hint,
  src,
  isCustom,
  previewClass,
  onPick,
  onReset,
  inputRef,
  busy,
}) {
  return (
    <article className="ui-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="m-0 text-sm font-semibold text-ink">{title}</h3>
          <p className="mt-1 m-0 text-xs text-muted">{hint}</p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold ${
            isCustom ? "bg-ok-soft text-ok" : "bg-elevated text-muted"
          }`}
        >
          {isCustom ? "Custom" : "Default"}
        </span>
      </div>

      <div className="mt-4 grid place-items-center rounded-lg border border-dashed border-line bg-[#10243a] p-4">
        <img src={src} alt={title} className={`object-contain drop-shadow-sm ${previewClass}`} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={onPick}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex cursor-pointer items-center rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
        >
          {busy ? "Saving…" : "Upload logo"}
        </button>
        <button
          type="button"
          disabled={busy || !isCustom}
          onClick={onReset}
          className="inline-flex cursor-pointer items-center rounded-xl border border-line bg-elevated px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          Reset to default
        </button>
      </div>
    </article>
  );
}

function ToggleRow({ label, hint, checked, disabled, onChange }) {
  return (
    <label className="flex items-start justify-between gap-3 rounded-lg border border-line bg-elevated/40 px-2.5 py-2">
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs text-muted">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
          checked ? "bg-accent" : "bg-line-strong"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </label>
  );
}

function SecurityAlarmSettingsCard() {
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [recipientDraft, setRecipientDraft] = useState("");
  const [cooldownDraft, setCooldownDraft] = useState("60");

  async function load() {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);
    try {
      const data = await getSecurityAlarmSettings({ signal: controller.signal });
      setSettings(data || {});
      setRecipientDraft(
        Array.isArray(data?.email_recipients) ? data.email_recipients.join(", ") : ""
      );
      setCooldownDraft(
        data?.email_cooldown_seconds != null ? String(data.email_cooldown_seconds) : "60"
      );
    } catch (err) {
      setError(
        err?.name === "AbortError"
          ? "Settings request timed out"
          : err.message || "Could not load alarm settings"
      );
      setSettings(null);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function patch(partial, key = "save") {
    setBusyKey(key);
    try {
      const updated = await updateSecurityAlarmSettings(partial);
      setSettings(updated || { ...(settings || {}), ...partial });
      if (updated?.email_recipients) {
        setRecipientDraft(
          Array.isArray(updated.email_recipients)
            ? updated.email_recipients.join(", ")
            : ""
        );
      }
      if (updated?.email_cooldown_seconds != null) {
        setCooldownDraft(String(updated.email_cooldown_seconds));
      }
      toast.success("Security alarm settings updated");
    } catch (err) {
      toast.error(err.message || "Could not update settings");
    } finally {
      setBusyKey(null);
    }
  }

  async function saveRecipients() {
    const recipients = recipientDraft
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
    await patch({ email_recipients: recipients }, "recipients");
  }

  async function saveCooldown() {
    const seconds = Number(cooldownDraft);
    if (!Number.isFinite(seconds) || seconds < 0) {
      toast.error("Cooldown must be a non-negative number of seconds");
      return;
    }
    await patch({ email_cooldown_seconds: Math.round(seconds) }, "cooldown");
  }

  return (
    <section className="ui-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="ui-section-title">Security alarm notifications</h2>
          <p className="ui-section-sub max-w-2xl">
            Alarm conditions and notification channels. SMTP credentials stay on the backend.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="ui-btn-primary"
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {loading ? (
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {[0, 1].map((column) => (
            <div key={column} className="flex flex-col gap-2.5">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-16 animate-pulse rounded-xl border border-line bg-elevated/60"
                />
              ))}
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="mt-3 rounded-xl border border-danger/20 bg-danger-soft/40 px-3 py-4 text-center">
          <p className="m-0 text-sm font-semibold text-danger">Could not load alarm settings</p>
          <p className="m-0 mt-1 text-sm text-muted">
            {error}. Update the API base URL if the tunnel is offline, then retry.
          </p>
          <button
            type="button"
            onClick={load}
            className="mt-3 ui-btn-primary"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="flex flex-col gap-2.5">
            <p className="m-0 text-[0.7rem] font-bold tracking-[0.12em] text-dim uppercase">
              Alarm conditions
            </p>
            <ToggleRow
              label="Security alarms enabled"
              hint="Master switch for the security alarm pipeline"
              checked={Boolean(settings?.enabled)}
              disabled={Boolean(busyKey)}
              onChange={(value) => patch({ enabled: value }, "enabled")}
            />
            <ToggleRow
              label="No Hardhat"
              checked={Boolean(settings?.no_hardhat)}
              disabled={Boolean(busyKey)}
              onChange={(value) => patch({ no_hardhat: value }, "no_hardhat")}
            />
            <ToggleRow
              label="No Mask"
              checked={Boolean(settings?.no_mask)}
              disabled={Boolean(busyKey)}
              onChange={(value) => patch({ no_mask: value }, "no_mask")}
            />
            <ToggleRow
              label="No Safety Vest"
              checked={Boolean(settings?.no_safety_vest)}
              disabled={Boolean(busyKey)}
              onChange={(value) => patch({ no_safety_vest: value }, "no_safety_vest")}
            />
            <ToggleRow
              label="Restricted Zone"
              checked={Boolean(settings?.restricted_zone)}
              disabled={Boolean(busyKey)}
              onChange={(value) => patch({ restricted_zone: value }, "restricted_zone")}
            />
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="m-0 text-[0.7rem] font-bold tracking-[0.12em] text-dim uppercase">
              Notification channels
            </p>
            <ToggleRow
              label="Email notifications"
              checked={Boolean(settings?.email_notifications_enabled)}
              disabled={Boolean(busyKey)}
              onChange={(value) =>
                patch({ email_notifications_enabled: value }, "email_notifications_enabled")
              }
            />
            <ToggleRow
              label="Sound notifications"
              checked={Boolean(settings?.sound_notifications_enabled)}
              disabled={Boolean(busyKey)}
              onChange={(value) =>
                patch({ sound_notifications_enabled: value }, "sound_notifications_enabled")
              }
            />
            <ToggleRow
              label="Dashboard notifications"
              checked={Boolean(settings?.dashboard_notifications_enabled)}
              disabled={Boolean(busyKey)}
              onChange={(value) =>
                patch(
                  { dashboard_notifications_enabled: value },
                  "dashboard_notifications_enabled"
                )
              }
            />

            <div className="rounded-xl border border-line bg-elevated/40 px-3 py-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">Email recipients</span>
                <span className="text-xs text-muted">Comma-separated addresses</span>
                <textarea
                  value={recipientDraft}
                  onChange={(event) => setRecipientDraft(event.target.value)}
                  rows={3}
                  className="rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  placeholder="ops@company.com, safety@company.com"
                />
              </label>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={saveRecipients}
                className="mt-2 ui-btn-primary"
              >
                {busyKey === "recipients" ? "Saving…" : "Save recipients"}
              </button>
            </div>

            <div className="rounded-xl border border-line bg-elevated/40 px-3 py-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-ink">Email cooldown</span>
                <span className="text-xs text-muted">Seconds between email alerts</span>
                <input
                  type="number"
                  min="0"
                  value={cooldownDraft}
                  onChange={(event) => setCooldownDraft(event.target.value)}
                  className="h-8 rounded-lg border border-line bg-panel px-2.5 text-xs text-ink outline-none focus:border-accent"
                />
              </label>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={saveCooldown}
                className="mt-2 ui-btn-primary"
              >
                {busyKey === "cooldown" ? "Saving…" : "Save cooldown"}
              </button>
            </div>

            {settings?.updated_at ? (
              <p className="m-0 text-xs text-dim">
                Last updated {new Date(settings.updated_at).toLocaleString()}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Settings() {
  const toast = useToast();
  const {
    fullLogoSrc,
    markLogoSrc,
    hasCustomFull,
    hasCustomMark,
    setFullLogo,
    setMarkLogo,
    resetLogos,
  } = useBrandLogos();

  const fullInputRef = useRef(null);
  const markInputRef = useRef(null);
  const [busyKey, setBusyKey] = useState(null);

  async function handleFull(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusyKey("full");
    try {
      await setFullLogo(file);
      toast.success("Sidebar logo updated");
    } catch (err) {
      toast.error(err.message || "Could not update logo");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleMark(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusyKey("mark");
    try {
      await setMarkLogo(file);
      toast.success("Collapsed logo updated");
    } catch (err) {
      toast.error(err.message || "Could not update logo");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="ui-page">
      <SecurityAlarmSettingsCard />

      <section className="ui-card">
        <h2 className="ui-section-title">Brand logos</h2>
        <p className="ui-section-sub max-w-2xl">
          Replace the sidebar logos used in this browser. Changes are saved locally. Prefer PNG
          with a transparent background for the dark sidebar.
        </p>
        {(hasCustomFull || hasCustomMark) && (
          <button
            type="button"
            className="mt-3 inline-flex cursor-pointer rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:bg-elevated hover:text-ink"
            onClick={() => {
              resetLogos();
              toast.info("Restored default isarva Nethra logos");
            }}
          >
            Reset all logos
          </button>
        )}
      </section>

      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <LogoSlot
          title="Expanded sidebar logo"
          hint="Full wordmark shown when the sidebar is open. Max 1.5 MB."
          src={fullLogoSrc}
          isCustom={hasCustomFull}
          previewClass="h-14 w-auto max-w-full"
          inputRef={fullInputRef}
          busy={busyKey === "full"}
          onPick={handleFull}
          onReset={async () => {
            setBusyKey("full");
            try {
              await setFullLogo(null);
              toast.info("Expanded logo reset");
            } finally {
              setBusyKey(null);
            }
          }}
        />
        <LogoSlot
          title="Collapsed sidebar mark"
          hint="Icon-only mark when the sidebar is collapsed. Max 1.5 MB."
          src={markLogoSrc}
          isCustom={hasCustomMark}
          previewClass="h-16 w-16"
          inputRef={markInputRef}
          busy={busyKey === "mark"}
          onPick={handleMark}
          onReset={async () => {
            setBusyKey("mark");
            try {
              await setMarkLogo(null);
              toast.info("Collapsed logo reset");
            } finally {
              setBusyKey(null);
            }
          }}
        />
      </section>
    </div>
  );
}
