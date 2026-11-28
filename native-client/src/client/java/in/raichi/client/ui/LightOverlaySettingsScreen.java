package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Settings for the compact low-block-light scanner. */
public final class LightOverlaySettingsScreen extends ScrollableClientScreen {
    private final Screen parent;
    public LightOverlaySettingsScreen(Screen parent) { super(Component.literal("Raichi Light Overlay")); this.parent = parent; }

    @Override protected void init() {
        int w = Math.min(330, width - 40), x = width / 2 - w / 2, y = 58;
        addRenderableWidget(RaichiButton.create(enabledText(), b -> {
            RaichiClient.CONFIG.setEnabled("light_overlay", !RaichiClient.CONFIG.enabled("light_overlay"));
            b.setMessage(enabledText());
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(thresholdText(), b -> {
            RaichiClient.CONFIG.lightOverlayThreshold = (RaichiClient.CONFIG.lightOverlayThreshold + 1) % 16;
            save(); b.setMessage(thresholdText());
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(radiusText(), b -> {
            int r = RaichiClient.CONFIG.lightOverlayRadius + 1;
            if (r > 9) r = 3;
            RaichiClient.CONFIG.lightOverlayRadius = r; save(); b.setMessage(radiusText());
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(cellText(), b -> {
            int c = RaichiClient.CONFIG.lightOverlayCellSize + 1;
            if (c > 5) c = 2;
            RaichiClient.CONFIG.lightOverlayCellSize = c; save(); b.setMessage(cellText());
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(Component.literal("Open in HUD Studio"), b -> minecraft.setScreen(new HudEditorScreen(this, "light_overlay")))
            .bounds(x, y, w, 22).build()); y += 34;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose()).bounds(x, y, w, 22).build());
    }
    private Component enabledText(){return Component.literal("Enabled: "+onOff(RaichiClient.CONFIG.enabled("light_overlay")));}
    private Component thresholdText(){return Component.literal("Block-light threshold: ≤ "+RaichiClient.CONFIG.lightOverlayThreshold);}
    private Component radiusText(){return Component.literal("Scan radius: "+RaichiClient.CONFIG.lightOverlayRadius+" blocks");}
    private Component cellText(){return Component.literal("Map cell size: "+RaichiClient.CONFIG.lightOverlayCellSize);}
    private static String onOff(boolean v){return v?"ON":"OFF";}
    private void save(){RaichiClient.CONFIG.save();RaichiClient.SMART.writeSession("light-overlay-settings");}
    @Override public void render(GuiGraphics g,int mx,int my,float d){SafeScreenRender.background(g,width,height);StudioText.center(g, font,"LIGHT OVERLAY",width/2,16,0xFFFFFFFF);StudioText.center(g, font,"Nearby low block-light scanner — not a guaranteed spawn predictor",width/2,31,0xFFB6A7FF);var s=RaichiClient.LIGHT.snapshot();StudioText.center(g, font,"Current scan: "+s.darkCount()+" dark candidate spaces",width/2,43,0xFF9EA6B5);SafeScreenRender.widgets(this,g,mx,my,d);}
    @Override public void onClose(){minecraft.setScreen(parent);}
}
