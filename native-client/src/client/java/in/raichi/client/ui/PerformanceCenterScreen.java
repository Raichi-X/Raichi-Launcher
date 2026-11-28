package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Measured performance diagnostics; no synthetic or unverified FPS-boost claims. */
public final class PerformanceCenterScreen extends Screen {
    private final Screen parent;

    public PerformanceCenterScreen(Screen parent) {
        super(Component.literal("Raichi Performance Center"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        int panel = Math.min(560, width - 40), gap = 10, col = (panel - gap) / 2;
        int left = width / 2 - panel / 2, right = left + col + gap, y = 104;

        addRenderableWidget(RaichiButton.create(cacheText(), b -> {
            RaichiClient.CONFIG.hudCacheEnabled = !RaichiClient.CONFIG.hudCacheEnabled;
            save(); b.setMessage(cacheText());
        }).bounds(left, y, col, 22).build());
        addRenderableWidget(RaichiButton.create(staticCacheText(), b -> {
            int value = RaichiClient.CONFIG.hudCacheStaticMs;
            value = value < 750 ? 1000 : value < 1500 ? 2000 : value < 2500 ? 3000 : 500;
            RaichiClient.CONFIG.hudCacheStaticMs = value;
            save(); b.setMessage(staticCacheText());
        }).bounds(right, y, col, 22).build()); y += 28;

        addRenderableWidget(RaichiButton.create(slowCacheText(), b -> {
            int value = RaichiClient.CONFIG.hudCacheSlowMs;
            value = value < 150 ? 250 : value < 400 ? 500 : value < 750 ? 1000 : 100;
            RaichiClient.CONFIG.hudCacheSlowMs = value;
            save(); b.setMessage(slowCacheText());
        }).bounds(left, y, col, 22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Performance HUD: " + onOff(RaichiClient.CONFIG.enabled("performance"))), b -> {
            RaichiClient.CONFIG.setEnabled("performance", !RaichiClient.CONFIG.enabled("performance"));
            b.setMessage(Component.literal("Performance HUD: " + onOff(RaichiClient.CONFIG.enabled("performance"))));
        }).bounds(right, y, col, 22).build()); y += 34;

        addRenderableWidget(RaichiButton.create(distanceText(),b->{
            var config=RaichiClient.CONFIG;
            if(!config.comfortableDistancePreset) {
                config.previousRenderDistance=minecraft.options.renderDistance().get();
                config.previousSimulationDistance=minecraft.options.simulationDistance().get();
                minecraft.options.renderDistance().set(Math.min(12,config.previousRenderDistance));
                minecraft.options.simulationDistance().set(Math.min(6,config.previousSimulationDistance));
                config.comfortableDistancePreset=true;
            } else {
                if(config.previousRenderDistance>0)minecraft.options.renderDistance().set(config.previousRenderDistance);
                if(config.previousSimulationDistance>0)minecraft.options.simulationDistance().set(config.previousSimulationDistance);
                config.comfortableDistancePreset=false;
            }
            minecraft.options.save();save();b.setMessage(distanceText());
        }).bounds(left,y,panel,22).build());y+=28;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose())
            .bounds(width / 2 - 110, y, 220, 22).build());
    }

    private void save() { RaichiClient.CONFIG.save(); RaichiClient.SMART.writeSession("performance-settings"); }
    private Component distanceText(){return Component.literal(RaichiClient.CONFIG.comfortableDistancePreset?"Restore previous view / simulation distances":"Comfortable distances: view ≤12 / simulation ≤6");}
    private Component cacheText() { return Component.literal("HUD caching: " + onOff(RaichiClient.CONFIG.hudCacheEnabled)); }
    private Component staticCacheText() { return Component.literal("Static refresh: " + RaichiClient.CONFIG.hudCacheStaticMs + " ms"); }
    private Component slowCacheText() { return Component.literal("Dynamic refresh: " + RaichiClient.CONFIG.hudCacheSlowMs + " ms"); }
    private static String onOff(boolean value) { return value ? "ON" : "OFF"; }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.background(g, width, height);
        var advice = RaichiClient.ADVISOR.evaluate(RaichiClient.PERF);
        StudioText.center(g, font, "PERFORMANCE CENTER", width / 2, 15, 0xFFFFFFFF);
        StudioText.center(g, font, "Measured locally — frame pacing over marketing numbers", width / 2, 29, 0xFFB6A7FF);
        int x = width / 2 - Math.min(520, width - 48) / 2;
        int y = 50;
        StudioText.draw(g, font, "FPS  " + minecraft.getFps() + "     AVG  " + RaichiClient.PERF.averageFps() + "     1% LOW  " + RaichiClient.PERF.onePercentLow(), x, y, 0xFFF2F4FF, false);
        StudioText.draw(g, font, "P95 FRAME  " + String.format("%.1f ms", RaichiClient.PERF.p95FrameMs()) + "     STUTTERS  " + RaichiClient.PERF.stutterCount(), x, y + 13, 0xFFC6CBD6, false);
        StudioText.draw(g, font, "MEMORY  " + RaichiClient.PERF.usedMemoryMb() + " / " + RaichiClient.PERF.maxMemoryMb() + " MB", x, y + 26, 0xFFC6CBD6, false);
        StudioText.draw(g, font, advice.status() + " — " + advice.message(), x, y + 43, advice.status().equals("STABLE") ? 0xFF9FE0B7 : 0xFFFFD27D, false);
        StudioText.draw(g, font, RaichiClient.INTEGRATIONS.performanceSummary(), x, y + 59, 0xFF9EA6B5, false);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() { minecraft.setScreen(parent); }
}
