import { LiveFeedCard } from "../components/dashboard/LiveFeedCard";
import { MultiCameraLivePanel } from "../components/dashboard/MultiCameraLivePanel";

export default function LiveMonitor() {
  return (
    <div className="ui-page">
      <MultiCameraLivePanel />

      <div>
        <div className="mb-2">
          <h2 className="ui-section-title">Single source</h2>
          <p className="ui-section-sub">
            Webcam, upload, or one saved camera with zone drawing
          </p>
        </div>
        <LiveFeedCard compact />
      </div>
    </div>
  );
}
