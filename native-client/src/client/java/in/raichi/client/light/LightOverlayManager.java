package in.raichi.client.light;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.LightLayer;

/**
 * Lightweight top-down dark-space scanner. It intentionally reports nearby
 * low block-light standing spaces instead of claiming guaranteed mob spawnability.
 */
public final class LightOverlayManager {
    public record Snapshot(boolean[][] dark, int radius, int threshold, int darkCount) { }

    private Snapshot snapshot = new Snapshot(new boolean[1][1], 0, 7, 0);
    private long nextScan;
    private BlockPos lastCenter = BlockPos.ZERO;
    private int lastRadius = -1;
    private int lastThreshold = -1;

    public void tick(Minecraft mc) {
        if (!RaichiClient.effectiveEnabled("light_overlay") || mc.player == null || mc.level == null) return;
        long now = System.currentTimeMillis();
        BlockPos center = mc.player.blockPosition();
        int radius = RaichiClient.CONFIG.lightOverlayRadius;
        int threshold = RaichiClient.CONFIG.lightOverlayThreshold;
        if (now < nextScan && center.equals(lastCenter) && radius == lastRadius && threshold == lastThreshold) return;
        nextScan = now + 350L;
        lastCenter = center;
        lastRadius = radius;
        lastThreshold = threshold;
        scan(mc, center, radius, threshold);
    }

    private void scan(Minecraft mc, BlockPos center, int radius, int threshold) {
        int size = radius * 2 + 1;
        boolean[][] dark = new boolean[size][size];
        int count = 0;
        for (int dz = -radius; dz <= radius; dz++) {
            for (int dx = -radius; dx <= radius; dx++) {
                boolean candidate = false;
                // Terrain may vary around the player. Check a small vertical band and
                // use the first walkable air-over-solid position found.
                for (int dy = -2; dy <= 2 && !candidate; dy++) {
                    BlockPos feet = center.offset(dx, dy, dz);
                    if (!mc.level.getBlockState(feet).isAir()) continue;
                    if (mc.level.getBlockState(feet.below()).isAir()) continue;
                    int blockLight = mc.level.getBrightness(LightLayer.BLOCK, feet);
                    candidate = blockLight <= threshold;
                }
                dark[dz + radius][dx + radius] = candidate;
                if (candidate) count++;
            }
        }
        snapshot = new Snapshot(dark, radius, threshold, count);
    }

    public Snapshot snapshot() { return snapshot; }
}
