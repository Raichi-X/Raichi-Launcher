package in.raichi.client.legacy;

import net.fabricmc.api.ClientModInitializer;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.math.BlockPos;
import org.lwjgl.glfw.GLFW;

public final class RaichiLegacyClient implements ClientModInitializer {
    static final int ACCENT = 0xffac8afa;
    static final int FOREGROUND = 0xfff4f0ff;
    static final int MUTED = 0xffb9aecf;
    static final LegacySettings SETTINGS = new LegacySettings();
    private static long fpsSampleStart;
    private static int framesInSample;
    private static int sampledFps;

    @Override
    public void onInitializeClient() {
        SETTINGS.load();
        System.out.println("Raichi Client 1.16.1 legacy adapter loaded");
    }

    public static boolean handleSettingsKey(long window, int key, int action) {
        if (action != GLFW.GLFW_PRESS || (key != GLFW.GLFW_KEY_F9 && key != GLFW.GLFW_KEY_RIGHT_SHIFT)) {
            return false;
        }

        MinecraftClient client = MinecraftClient.getInstance();
        if (window != client.getWindow().getHandle()) {
            return false;
        }

        Screen screen = client.currentScreen;
        if (screen instanceof LegacySettingsScreen) {
            ((LegacySettingsScreen) screen).onClose();
            return true;
        }

        if (screen instanceof TitleScreen || (screen == null && client.player != null)) {
            client.openScreen(new LegacySettingsScreen(screen));
            System.out.println("Raichi Client settings opened");
            return true;
        }
        return false;
    }

    public static void renderHud(MatrixStack matrices) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (client.player == null || client.options.hudHidden || client.options.debugEnabled) {
            fpsSampleStart = 0;
            return;
        }

        int y = 8;
        if (SETTINGS.showFps) {
            updateFps(System.nanoTime());
            if (sampledFps > 0) {
                renderBadge(client, matrices, sampledFps + " FPS", y);
                y += 22;
            }
        } else {
            fpsSampleStart = 0;
        }

        if (SETTINGS.showCoordinates) {
            BlockPos position = client.player.getBlockPos();
            renderBadge(client, matrices, "XYZ " + position.getX() + " / " + position.getY() + " / " + position.getZ(), y);
        }
    }

    private static void updateFps(long now) {
        if (fpsSampleStart == 0) {
            fpsSampleStart = now;
            framesInSample = 0;
            sampledFps = 0;
            return;
        }

        framesInSample++;
        long elapsed = now - fpsSampleStart;
        if (elapsed >= 500_000_000L) {
            sampledFps = (int) Math.round(framesInSample * 1_000_000_000.0 / elapsed);
            framesInSample = 0;
            fpsSampleStart = now;
        }
    }

    private static void renderBadge(MinecraftClient client, MatrixStack matrices, String label, int y) {
        int width = client.textRenderer.getWidth(label) + 16;
        DrawableHelper.fill(matrices, 8, y, 8 + width, y + 18, 0xd6161420);
        DrawableHelper.fill(matrices, 8, y, 10, y + 18, ACCENT);
        client.textRenderer.drawWithShadow(matrices, label, 16, y + 5, FOREGROUND);
    }
}
