package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

import java.util.List;

/** Coordinates 2.0 configuration: choose primary and comparison dimensions independently. */
public final class CoordinatesSettingsScreen extends ScrollableClientScreen {
    private static final List<String> PRIMARY = List.of("CURRENT", "OVERWORLD", "NETHER", "END");
    private static final List<String> COMPARE = List.of("AUTO", "OVERWORLD", "NETHER", "END");
    private final Screen parent;

    public CoordinatesSettingsScreen(Screen parent) {
        super(Component.literal("Coordinates 2.0"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        int w = Math.min(300, width - 40);
        int x = width / 2 - w / 2;
        int y = 55;

        addRenderableWidget(RaichiButton.create(primaryText(), b -> {
            RaichiClient.CONFIG.coordinatePrimaryDimension = next(PRIMARY, RaichiClient.CONFIG.coordinatePrimaryDimension);
            save(); b.setMessage(primaryText());
        }).bounds(x, y, w, 22).build()); y += 28;

        addRenderableWidget(RaichiButton.create(compareText(), b -> {
            RaichiClient.CONFIG.coordinateComparisonDimension = next(COMPARE, RaichiClient.CONFIG.coordinateComparisonDimension);
            save(); b.setMessage(compareText());
        }).bounds(x, y, w, 22).build()); y += 28;

        addRenderableWidget(RaichiButton.create(toggle("Show comparison", RaichiClient.CONFIG.coordinatesComparison), b -> {
            RaichiClient.CONFIG.coordinatesComparison = !RaichiClient.CONFIG.coordinatesComparison;
            save(); b.setMessage(toggle("Show comparison", RaichiClient.CONFIG.coordinatesComparison));
        }).bounds(x, y, w, 22).build()); y += 28;

        addRenderableWidget(RaichiButton.create(toggle("Compact separators", RaichiClient.CONFIG.coordinatesCompact), b -> {
            RaichiClient.CONFIG.coordinatesCompact = !RaichiClient.CONFIG.coordinatesCompact;
            save(); b.setMessage(toggle("Compact separators", RaichiClient.CONFIG.coordinatesCompact));
        }).bounds(x, y, w, 22).build()); y += 28;

        int half = (w - 10) / 3;
        addRenderableWidget(RaichiButton.create(toggle("X", RaichiClient.CONFIG.coordinatesShowX), b -> {
            RaichiClient.CONFIG.coordinatesShowX = !RaichiClient.CONFIG.coordinatesShowX; save(); b.setMessage(toggle("X", RaichiClient.CONFIG.coordinatesShowX));
        }).bounds(x, y, half, 22).build());
        addRenderableWidget(RaichiButton.create(toggle("Y", RaichiClient.CONFIG.coordinatesShowY), b -> {
            RaichiClient.CONFIG.coordinatesShowY = !RaichiClient.CONFIG.coordinatesShowY; save(); b.setMessage(toggle("Y", RaichiClient.CONFIG.coordinatesShowY));
        }).bounds(x + half + 5, y, half, 22).build());
        addRenderableWidget(RaichiButton.create(toggle("Z", RaichiClient.CONFIG.coordinatesShowZ), b -> {
            RaichiClient.CONFIG.coordinatesShowZ = !RaichiClient.CONFIG.coordinatesShowZ; save(); b.setMessage(toggle("Z", RaichiClient.CONFIG.coordinatesShowZ));
        }).bounds(x + (half + 5) * 2, y, half, 22).build()); y += 34;

        addRenderableWidget(RaichiButton.create(Component.literal("Open in HUD Studio"), b -> minecraft.setScreen(new HudEditorScreen(parent, "coordinates")))
            .bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose()).bounds(x, y, w, 22).build());
    }

    private void save() { RaichiClient.CONFIG.save(); RaichiClient.SMART.writeSession("coordinates-settings"); }
    private Component primaryText() { return Component.literal("Primary dimension: " + pretty(RaichiClient.CONFIG.coordinatePrimaryDimension)); }
    private Component compareText() { return Component.literal("Compare with: " + pretty(RaichiClient.CONFIG.coordinateComparisonDimension)); }
    private static Component toggle(String label, boolean value) { return Component.literal(label + ": " + (value ? "ON" : "OFF")); }
    private static String pretty(String value) { return value == null ? "Current" : value.substring(0,1).toUpperCase() + value.substring(1).toLowerCase(); }
    private static String next(List<String> values, String current) {
        int i = values.indexOf(current == null ? "" : current.toUpperCase());
        return values.get((i + 1 + values.size()) % values.size());
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.background(g, width, height);
        StudioText.center(g, font, "COORDINATES 2.0", width / 2, 18, 0xFFFFFFFF);
        StudioText.center(g, font, "Overworld ↔ Nether uses 8:1 X/Z · Y remains unchanged", width / 2, 33, 0xFFBBAEFF);
        if (height >= 370) {
            int px = width / 2 - 120, py = height - 105;
            g.fill(px, py, px + 240, py + 58, 0x88111722);
            g.submitOutline(px, py, 240, 58, 0x669A7BFF);
            StudioText.draw(g, font, "LIVE HUD PREVIEW", px + 7, py + 6, 0xFFAAA1C7, false);
            RaichiClient.HUD.renderPreview(g, "coordinates", px + 4, py + 15, 232, 39);
        }
        StudioText.center(g, font, "End comparison is a 1:1 positional reference (no canonical portal ratio)", width / 2, height - 24, 0xFF888F9F);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() { minecraft.setScreen(parent); }
}
