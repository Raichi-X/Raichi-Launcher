package work.verification.legacy;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.world.CreateWorldScreen;
import net.minecraft.client.gui.screen.world.SelectWorldScreen;
import net.minecraft.client.gui.widget.ButtonWidget;
import org.lwjgl.glfw.GLFW;
import work.verification.legacy.mixin.KeyboardInvoker;

/** Never activates without the exact marked disposable game path. Not shipped. */
public final class LegacyVerify {
    private static Path game;
    private static int stage, ticks;
    private static long start;
    private static boolean rejected;
    private static final List<String> checks = new ArrayList<>();

    public static void tick(MinecraftClient client) {
        if (stage < 0 || rejected) return;
        if (game == null) {
            String configured = System.getProperty("raichi.verification.game");
            if (configured == null) { rejected = true; return; }
            try {
                Path candidate = Paths.get(configured).toRealPath();
                if (!candidate.equals(client.runDirectory.toPath().toRealPath()) || !Files.isRegularFile(candidate.resolve("RAICHI_DISPOSABLE_VERIFICATION"))) {
                    rejected = true; return;
                }
                game = candidate;
                start = System.nanoTime();
            } catch (Exception error) { rejected = true; return; }
        }
        try {
            if (System.nanoTime() - start > 180_000_000_000L) throw new IllegalStateException("Timed out at stage " + stage);
            switch (stage) {
                case 0:
                    if (!(client.currentScreen instanceof TitleScreen) || ++ticks < 30) return;
                    checks.add("Reached actual legacy title screen");
                    client.openScreen(new SelectWorldScreen(client.currentScreen));
                    next(); break;
                case 1:
                    // Some legacy releases skip the empty world list and open creation immediately.
                    if (client.currentScreen instanceof CreateWorldScreen) { next(); break; }
                    if (!(client.currentScreen instanceof SelectWorldScreen) || ++ticks < 10) return;
                    press(client.currentScreen, "Create New World"); next(); break;
                case 2:
                    if (!(client.currentScreen instanceof CreateWorldScreen) || ++ticks < 20) return;
                    press(client.currentScreen, "Create New World"); next(); break;
                case 3:
                    if (client.world == null || client.player == null || client.getServer() == null || client.currentScreen != null || ++ticks < 50) return;
                    checks.add("Loaded and rendered a newly generated integrated world");
                    key(client, GLFW.GLFW_KEY_F9); next(); break;
                case 4:
                    if (++ticks < 10) return;
                    verifySettings(client);
                    checks.add("Actual keyboard hook opens Raichi settings with F9");
                    press(client.currentScreen, "FPS: On");
                    press(client.currentScreen, "Coordinates: Off");
                    String saved = readSettings();
                    if (!saved.contains("showFps=false") || !saved.contains("showCoordinates=true")) throw new IllegalStateException("Widget settings did not persist");
                    checks.add("Independent FPS and coordinate toggles persist their actual values");
                    client.currentScreen.onClose(); key(client, GLFW.GLFW_KEY_RIGHT_SHIFT); next(); break;
                case 5:
                    if (++ticks < 10) return;
                    verifySettings(client);
                    checks.add("Actual keyboard hook reopens settings with Right Shift");
                    press(client.currentScreen, "Reset to defaults");
                    String reset = readSettings();
                    if (!reset.contains("showFps=true") || !reset.contains("showCoordinates=false")) throw new IllegalStateException("Default reset did not persist");
                    checks.add("Default reset restores both settings");
                    finish(client, null); break;
                default: throw new IllegalStateException("Unknown verification stage");
            }
        } catch (Throwable error) { finish(client, error); }
    }

    private static void verifySettings(MinecraftClient client) {
        if (client.currentScreen == null || !"Raichi Client".equals(client.currentScreen.getTitle().getString())) throw new IllegalStateException("Raichi settings did not open");
    }
    private static void press(Screen screen, String label) {
        ButtonWidget button = screen.children().stream().filter(ButtonWidget.class::isInstance).map(ButtonWidget.class::cast)
            .filter(row -> label.equals(row.getMessage().getString())).findFirst().orElseThrow(() -> new IllegalStateException("Missing " + label));
        button.onPress();
    }
    private static void key(MinecraftClient client, int key) {
        ((KeyboardInvoker)client.keyboard).raichi$invokeKey(client.getWindow().getHandle(), key, 0, GLFW.GLFW_PRESS, 0);
    }
    private static String readSettings() throws Exception {
        return new String(Files.readAllBytes(game.resolve("config/raichi-client-legacy-1161.properties")), StandardCharsets.UTF_8);
    }
    private static void next() { stage++; ticks = 0; }
    private static void finish(MinecraftClient client, Throwable failure) {
        stage = -1;
        try {
            String result = failure == null ? "PASS" : "FAIL: " + failure;
            Files.write(game.resolve("native-receipt.txt"), (result + "\n" + String.join("\n", checks)).getBytes(StandardCharsets.UTF_8));
        } catch (Exception error) { error.printStackTrace(); }
        client.scheduleStop();
    }
}
