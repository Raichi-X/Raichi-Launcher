package in.raichi.client.creator;

import in.raichi.client.RaichiClient;

/** Raichi-owned capture/privacy behavior; no ReplayMod internals are patched. */
public final class CreatorModeManager {
    public boolean shouldRenderWidget(String id) {
        if (RaichiClient.CONFIG.cleanCapture) return false;
        if (RaichiClient.CONFIG.streamerMode) {
            if (RaichiClient.CONFIG.hideCoordinatesInStreamer && "coordinates".equals(id)) return false;
            if (RaichiClient.CONFIG.hideServerInStreamer && "server_status".equals(id)) return false;
        }
        return true;
    }

    public boolean shouldRenderCrosshair() { return !RaichiClient.CONFIG.cleanCapture; }
    public double accessibilityScale() {
        double base = Math.max(0.75, Math.min(1.75, RaichiClient.CONFIG.uiScale));
        if (RaichiClient.CONFIG.largeText) base = Math.max(base, 1.15);
        return base;
    }

    public String summary() {
        if (RaichiClient.CONFIG.cleanCapture) return "CLEAN CAPTURE";
        if (RaichiClient.CONFIG.creatorMode) return "CREATOR · " + RaichiClient.INTEGRATIONS.creatorSummary();
        if (RaichiClient.CONFIG.streamerMode) return "STREAMER PRIVACY";
        return RaichiClient.INTEGRATIONS.creatorSummary();
    }
}
