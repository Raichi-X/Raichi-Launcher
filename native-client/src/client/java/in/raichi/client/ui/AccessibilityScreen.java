package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** A single, keyboard/narrator-friendly place for Raichi and Minecraft accessibility controls. */
public final class AccessibilityScreen extends ScrollableClientScreen {
    private final Screen parent;
    private StudioValueSlider textScale;
    private StudioValueSlider hudScale;
    private String status = "";

    public AccessibilityScreen(Screen parent) {
        super(Component.literal("Raichi Accessibility"));
        this.parent = parent;
    }

    @Override protected void init() {
        clearWidgets();
        int panelWidth = Math.min(560, this.width - 24);
        int panelHeight = Math.min(388, this.height - 20);
        int x = (this.width - panelWidth) / 2 + 20;
        int width = panelWidth - 40;
        int y = (this.height - panelHeight) / 2 + 66;
        int row = 30;

        addRenderableWidget(toggle("Reduced motion", () -> RaichiClient.CONFIG.reducedMotion,
            () -> RaichiClient.CONFIG.reducedMotion = !RaichiClient.CONFIG.reducedMotion, x, y, width)); y += row;
        addRenderableWidget(toggle("High contrast", () -> RaichiClient.CONFIG.highContrast,
            () -> RaichiClient.CONFIG.highContrast = !RaichiClient.CONFIG.highContrast, x, y, width)); y += row;
        addRenderableWidget(toggle("Large HUD text", () -> RaichiClient.CONFIG.largeText,
            () -> RaichiClient.CONFIG.largeText = !RaichiClient.CONFIG.largeText, x, y, width)); y += 34;

        textScale = new StudioValueSlider(x, y, width, "HUD text scale", .75, 1.75, .05,
            RaichiClient.CONFIG.uiScale, value -> RaichiClient.CONFIG.uiScale = value,
            value -> String.format(java.util.Locale.ROOT, "%.2fx", value));
        textScale.bind(() -> RaichiClient.CONFIG.uiScale);
        addRenderableWidget(textScale); y += 56;

        hudScale = new StudioValueSlider(x, y, width, "Overall HUD size", .65, 1.25, .025,
            RaichiClient.CONFIG.hudGlobalScale, value -> RaichiClient.CONFIG.hudGlobalScale = value,
            value -> String.format(java.util.Locale.ROOT, "%.0f%%", value * 100));
        hudScale.bind(() -> RaichiClient.CONFIG.hudGlobalScale);
        addRenderableWidget(hudScale); y += 60;

        addRenderableWidget(RaichiButton.create(Component.literal("Open Minecraft accessibility options"), b -> {
            flushSliders();
            minecraft.setScreen(new net.minecraft.client.gui.screens.options.AccessibilityOptionsScreen(this, minecraft.options));
        }).bounds(x, y, width, 24).build()); y += 30;

        addRenderableWidget(RaichiButton.create(Component.literal("Reset Raichi accessibility"), b -> {
            RaichiClient.CONFIG.reducedMotion = false;
            RaichiClient.CONFIG.highContrast = false;
            RaichiClient.CONFIG.largeText = false;
            RaichiClient.CONFIG.uiScale = 1.0;
            RaichiClient.CONFIG.hudGlobalScale = 1.0;
            save();
            init();
        }).bounds(x, y, width, 24).build());

        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose())
            .bounds(width / 2 + x - 90, this.height - 34, 180, 22).build());
    }

    private RaichiButton toggle(String label, java.util.function.BooleanSupplier value, Runnable flip,
                                int x, int y, int width) {
        var button = RaichiButton.create(toggleText(label, value.getAsBoolean()), b -> {
            flip.run(); save(); b.setMessage(toggleText(label, value.getAsBoolean()));
        }).bounds(x, y, width, 24).build();
        button.setToggle(() -> value.getAsBoolean());
        return button;
    }

    private Component toggleText(String label, boolean value) {
        return Component.literal(label + "   ·   " + (value ? "ON" : "OFF"));
    }

    private void flushSliders() {
        if (textScale != null) textScale.flush();
        if (hudScale != null) hudScale.flush();
    }

    private void save() {
        try {
            RaichiClient.CONFIG.save();
            status = "Accessibility settings saved";
        } catch (Throwable error) {
            RaichiClient.reportError("accessibility-save", error);
            status = "Could not save accessibility settings";
        }
    }

    @Override public void tick() {
        super.tick();
        if (textScale != null) textScale.flushIfIdle();
        if (hudScale != null) hudScale.flushIfIdle();
    }

    @Override public void render(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.background(g, width, height);
        int panelWidth = Math.min(560, width - 24);
        int panelHeight = Math.min(388, height - 20);
        int panelX = (width - panelWidth) / 2, panelY = (height - panelHeight) / 2;
        StudioText.rounded(g, panelX, panelY, panelWidth, panelHeight, 10, StudioTheme.PANEL);
        StudioText.roundedOutline(g, panelX, panelY, panelWidth, panelHeight, 10, StudioTheme.STROKE);
        StudioText.rounded(g, panelX + 1, panelY + 1, 3, panelHeight - 2, 1, StudioTheme.ACCENT);
        StudioText.heading(g, font, "ACCESSIBILITY", panelX + 18, panelY + 14);
        StudioText.draw(g, font, "Readable controls, reduced motion and native Minecraft options",
            panelX + 18, panelY + 39, StudioTheme.MUTED, false);
        StudioText.draw(g, font, "Tab to move · Enter or Space to change · sliders also respond to arrow keys",
            panelX + 18, panelY + panelHeight - 19, StudioTheme.FAINT, false);
        if (!status.isBlank()) StudioText.center(g, font, status, width / 2, 50, StudioTheme.ACCENT);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() {
        flushSliders();
        try { RaichiClient.CONFIG.save(); }
        catch (Throwable error) { RaichiClient.reportError("accessibility-close", error); }
        minecraft.setScreen(parent);
    }
}
