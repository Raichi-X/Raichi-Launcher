package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Premium, crash-contained global Raichi Client settings. */
public final class RaichiSettingsScreen extends ScrollableClientScreen {
    private final Screen parent;
    private String status = "";

    public RaichiSettingsScreen(Screen parent) {
        super(Component.literal("Raichi Settings"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        clearWidgets();
        int panelW = Math.min(720, Math.max(240, width - 36));
        int x = width / 2 - panelW / 2;
        int colGap = 10;
        int colW = (panelW - 36 - colGap) / 2;
        int left = x + 18, right = left + colW + colGap;
        int y = Math.max(66, height / 2 - 170), step = 28;

        addRenderableWidget(RaichiButton.create(zoomText(), b -> {
            double z = RaichiClient.CONFIG.zoomFactor + 1;
            if (z > 8) z = 2;
            RaichiClient.CONFIG.zoomFactor = z;
            save("Zoom updated"); b.setMessage(zoomText());
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Streamer privacy", RaichiClient.CONFIG.streamerMode), b -> {
            RaichiClient.CONFIG.streamerMode = !RaichiClient.CONFIG.streamerMode;
            save("Privacy updated"); b.setMessage(toggleText("Streamer privacy", RaichiClient.CONFIG.streamerMode));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(toggleText("Smooth zoom", RaichiClient.CONFIG.smoothZoom), b -> {
            RaichiClient.CONFIG.smoothZoom = !RaichiClient.CONFIG.smoothZoom;
            save("Zoom updated"); b.setMessage(toggleText("Smooth zoom", RaichiClient.CONFIG.smoothZoom));
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Hide coordinates", RaichiClient.CONFIG.hideCoordinatesInStreamer), b -> {
            RaichiClient.CONFIG.hideCoordinatesInStreamer = !RaichiClient.CONFIG.hideCoordinatesInStreamer;
            save("Privacy updated"); b.setMessage(toggleText("Hide coordinates", RaichiClient.CONFIG.hideCoordinatesInStreamer));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(toggleText("Zoom sensitivity", RaichiClient.CONFIG.zoomSensitivity), b -> {
            RaichiClient.CONFIG.zoomSensitivity = !RaichiClient.CONFIG.zoomSensitivity;
            save("Zoom updated"); b.setMessage(toggleText("Zoom sensitivity", RaichiClient.CONFIG.zoomSensitivity));
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Hide server identity", RaichiClient.CONFIG.hideServerInStreamer), b -> {
            RaichiClient.CONFIG.hideServerInStreamer = !RaichiClient.CONFIG.hideServerInStreamer;
            save("Privacy updated"); b.setMessage(toggleText("Hide server identity", RaichiClient.CONFIG.hideServerInStreamer));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(toggleText("Toggle sprint", RaichiClient.CONFIG.toggleSprint), b -> {
            RaichiClient.CONFIG.toggleSprint = !RaichiClient.CONFIG.toggleSprint;
            save("Movement updated"); b.setMessage(toggleText("Toggle sprint", RaichiClient.CONFIG.toggleSprint));
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Creator mode", RaichiClient.CONFIG.creatorMode), b -> {
            RaichiClient.CONFIG.creatorMode = !RaichiClient.CONFIG.creatorMode;
            save("Creator mode updated"); b.setMessage(toggleText("Creator mode", RaichiClient.CONFIG.creatorMode));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(toggleText("Crosshair dot", RaichiClient.CONFIG.crosshairDot), b -> {
            RaichiClient.CONFIG.crosshairDot = !RaichiClient.CONFIG.crosshairDot;
            save("Crosshair updated"); b.setMessage(toggleText("Crosshair dot", RaichiClient.CONFIG.crosshairDot));
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Clean capture", RaichiClient.CONFIG.cleanCapture), b -> {
            RaichiClient.CONFIG.cleanCapture = !RaichiClient.CONFIG.cleanCapture;
            save("Capture updated"); b.setMessage(toggleText("Clean capture", RaichiClient.CONFIG.cleanCapture));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(uiScaleText(), b -> {
            double s = RaichiClient.CONFIG.uiScale + .1;
            if (s > 1.7) s = .8;
            RaichiClient.CONFIG.uiScale = Math.round(s * 10.0) / 10.0;
            save("UI scale updated"); b.setMessage(uiScaleText());
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Reduced motion", RaichiClient.CONFIG.reducedMotion), b -> {
            RaichiClient.CONFIG.reducedMotion = !RaichiClient.CONFIG.reducedMotion;
            save("Motion updated"); b.setMessage(toggleText("Reduced motion", RaichiClient.CONFIG.reducedMotion));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(hudScaleText(), b -> {
            double s = RaichiClient.CONFIG.hudGlobalScale + .05;
            if (s > 1.25) s = .65;
            RaichiClient.CONFIG.hudGlobalScale = Math.round(s * 20.0) / 20.0;
            save("HUD size updated"); b.setMessage(hudScaleText());
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(toggleText("Premium game buttons", RaichiClient.CONFIG.premiumGameButtons), b -> {
            RaichiClient.CONFIG.premiumGameButtons = !RaichiClient.CONFIG.premiumGameButtons;
            save("HUD style updated"); b.setMessage(toggleText("Premium game buttons", RaichiClient.CONFIG.premiumGameButtons));
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(toggleText("Vanilla look", RaichiClient.CONFIG.vanillaLook), b -> {
            RaichiClient.CONFIG.vanillaLook = !RaichiClient.CONFIG.vanillaLook;
            save("Vanilla look updated; custom layout preserved"); b.setMessage(toggleText("Vanilla look", RaichiClient.CONFIG.vanillaLook));
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(fallingText(), b -> {
            double next = RaichiClient.CONFIG.fallingThresholdBlocks + 1;
            RaichiClient.CONFIG.fallingThresholdBlocks = next > 5 ? 2 : next;
            save("Falling threshold updated"); b.setMessage(fallingText());
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(gameScaleText(), b -> {
            int current = minecraft.options.guiScale().get();
            minecraft.options.guiScale().set(current >= 6 ? 0 : current + 1);
            minecraft.options.save(); minecraft.resizeDisplay();
        }).bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Reset game UI: Vanilla Auto"), b -> {
            minecraft.options.guiScale().set(0);
            minecraft.options.save(); minecraft.resizeDisplay();
        }).bounds(right, y, colW, 22).build()); y += step;

        addRenderableWidget(RaichiButton.create(pointerText(), b -> {
            RaichiClient.CONFIG.menuPointerStyle=MenuPointer.next(RaichiClient.CONFIG.menuPointerStyle);
            save("Menu pointer updated");b.setMessage(pointerText());
        }).bounds(left,y,colW,22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Crosshair Studio"),b->safeNavigate(new CrosshairStudioScreen(this)))
            .bounds(right,y,colW,22).build()); y+=step+8;

        addRenderableWidget(RaichiButton.create(Component.literal("HUD STUDIO"), b -> safeNavigate(new HudEditorScreen(this)))
            .bounds(left, y, colW, 22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("COSMETIC LOCKER"), b -> safeNavigate(new ClientCosmeticsScreen(this)))
            .bounds(right, y, colW, 22).build()); y += step + 4;

        addRenderableWidget(RaichiButton.create(Component.literal("DONE"), b -> onClose())
            .bounds(width / 2 - 90, y, 180, 22).build());
    }

    private void safeNavigate(Screen next) {
        try { minecraft.setScreen(next); }
        catch (Throwable error) { RaichiClient.reportError("settings-navigation", error); status = "Could not open that screen"; }
    }

    private void save(String message) {
        try { RaichiClient.CONFIG.save(); status = message; }
        catch (Throwable error) { RaichiClient.reportError("settings-save", error); status = "Settings save failed"; }
    }

    private Component zoomText() { return Component.literal("Zoom: " + String.format("%.0fx", RaichiClient.CONFIG.zoomFactor)); }
    private Component pointerText() { return Component.literal("Menu pointer: " + RaichiClient.CONFIG.menuPointerStyle.toLowerCase(java.util.Locale.ROOT)); }
    private Component fallingText() { return Component.literal("Falling after " + String.format("%.0f", RaichiClient.CONFIG.fallingThresholdBlocks) + " blocks"); }
    private Component gameScaleText() { int value = minecraft.options.guiScale().get(); return Component.literal("Game UI: " + (value == 0 ? "Auto (Vanilla)" : "Scale " + value)); }
    private Component uiScaleText() { return Component.literal("HUD text scale: " + String.format("%.1fx", RaichiClient.CONFIG.uiScale)); }
    private Component hudScaleText() { return Component.literal("HUD size: " + String.format("%.2fx", RaichiClient.CONFIG.hudGlobalScale)); }
    private Component toggleText(String name, boolean value) { return Component.literal(name + ": " + (value ? "ON" : "OFF")); }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        g.fill(0, 0, width, height, StudioTheme.BACKDROP);
        int panelW = Math.min(720, Math.max(240, width - 36));
        int panelH = Math.min(430, Math.max(180, height - 28));
        int x = width / 2 - panelW / 2, y = height / 2 - panelH / 2;
        g.fill(x, y, x + panelW, y + panelH, StudioTheme.PANEL);
        g.submitOutline(x, y, panelW, panelH, 0x553D4656);
        g.fill(x, y, x + 3, y + panelH, StudioTheme.ACCENT);
        StudioText.draw(g, font, "CLIENT SETTINGS", x + 18, y + 16, 0xFFFFFFFF, true);
        StudioText.draw(g, font, "Gameplay, privacy and presentation • local configuration only", x + 18, y + 31, StudioTheme.MUTED, false);
        if (!status.isBlank()) StudioText.center(g, font, status, width / 2, height - 49, 0xFF9A86FF);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() {
        try { minecraft.setScreen(parent); }
        catch (Throwable error) { RaichiClient.reportError("settings-close", error); }
    }
}
