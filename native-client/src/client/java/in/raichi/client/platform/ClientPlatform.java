package in.raichi.client.platform;

import in.raichi.client.addon.DeclarativeAddonManager;
import in.raichi.client.compat.CompatibilityGuardian;
import in.raichi.client.sync.SyncStateWriter;
import java.util.*;

public final class ClientPlatform {
    public static final int PROTOCOL = 3;
    public static final String ADAPTER_ID = "fabric-1.21.11";
    private static final Set<String> BRIDGE_KEYS = Set.of(
        "server", "world", "mode", "event", "resourcepack", "voice", "market", "rewards", "pvp", "player", "online"
    );

    private final DeclarativeAddonManager addons = new DeclarativeAddonManager();
    private final CompatibilityGuardian guardian = new CompatibilityGuardian();
    private final SyncStateWriter sync = new SyncStateWriter();
    private long nextRefresh;

    public void initialize() {
        refresh();
    }

    public void tick() {
        long now = System.currentTimeMillis();
        if (now >= nextRefresh) refresh();
    }

    private void refresh() {
        addons.reload();
        guardian.scan();
        sync.write(ADAPTER_ID, addons.loadedCount(), addons.rejectedCount(), guardian.summary());
        nextRefresh = System.currentTimeMillis() + 15_000L;
    }

    public int addonCount() { return addons.loadedCount(); }
    public int rejectedAddonCount() { return addons.rejectedCount(); }
    public String compatibilitySummary() { return guardian.summary(); }
    public String adapterId() { return ADAPTER_ID; }

    public boolean allowedBridgeDataKey(String key) {
        if (key == null || key.length() > 64) return false;
        String normalized = key.toLowerCase(Locale.ROOT);
        if (normalized.contains("command") || normalized.contains("exec") || normalized.contains("script") || normalized.contains("process")) return false;
        int dot = normalized.indexOf('.');
        String root = dot < 0 ? normalized : normalized.substring(0, dot);
        return BRIDGE_KEYS.contains(root);
    }
}
