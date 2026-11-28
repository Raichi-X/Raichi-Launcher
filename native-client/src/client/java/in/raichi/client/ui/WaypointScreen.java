package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Per-world/server waypoint manager. */
public final class WaypointScreen extends Screen {
    private final Screen parent;
    private EditBox name;
    private String status = "";

    public WaypointScreen(Screen parent) {
        super(Component.literal("Raichi Waypoints"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        int w = Math.min(360, width - 40), x = width / 2 - w / 2, y = 52;
        name = new StudioEditBox(font, x, y, w, 22, Component.literal("Waypoint name"));
        name.setHint(Component.literal("Waypoint name"));
        addRenderableWidget(name); y += 30;

        addRenderableWidget(RaichiButton.create(Component.literal("Add current position"), b -> {
            var wp = RaichiClient.WAYPOINTS.addCurrent(minecraft, name.getValue());
            status = wp == null ? "Join a world first" : "Added " + wp.name;
            name.setValue("");
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(Component.literal("Next waypoint"), b -> {
            var wp = RaichiClient.WAYPOINTS.next(minecraft);
            status = wp == null ? "No waypoint in this world/dimension" : "Active: " + wp.name;
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(Component.literal("Delete active waypoint"), b -> {
            status = RaichiClient.WAYPOINTS.deleteActive(minecraft) ? "Active waypoint deleted" : "No active waypoint";
        }).bounds(x, y, w, 22).build()); y += 28;

        addRenderableWidget(RaichiButton.create(coordsText(), b -> {
            RaichiClient.CONFIG.waypointShowCoordinates = !RaichiClient.CONFIG.waypointShowCoordinates;
            save(); b.setMessage(coordsText());
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(directionText(), b -> {
            RaichiClient.CONFIG.waypointShowDirection = !RaichiClient.CONFIG.waypointShowDirection;
            save(); b.setMessage(directionText());
        }).bounds(x, y, w, 22).build()); y += 28;
        addRenderableWidget(RaichiButton.create(Component.literal("Open Waypoints in HUD Studio"), b -> minecraft.setScreen(new HudEditorScreen(this, "waypoints")))
            .bounds(x, y, w, 22).build()); y += 34;
        addRenderableWidget(RaichiButton.create(Component.literal("Done"), b -> onClose()).bounds(x, y, w, 22).build());
    }

    private Component coordsText() { return Component.literal("Show coordinates: " + onOff(RaichiClient.CONFIG.waypointShowCoordinates)); }
    private Component directionText() { return Component.literal("Show direction: " + onOff(RaichiClient.CONFIG.waypointShowDirection)); }
    private static String onOff(boolean v) { return v ? "ON" : "OFF"; }
    private void save() { RaichiClient.CONFIG.save(); RaichiClient.SMART.writeSession("waypoint-settings"); }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        SafeScreenRender.background(g, width, height);
        StudioText.center(g, font, "WAYPOINTS", width / 2, 16, 0xFFFFFFFF);
        StudioText.center(g, font, RaichiClient.WAYPOINTS.summary(minecraft), width / 2, 30, 0xFFB6A7FF);
        if (!status.isBlank()) StudioText.center(g, font, status, width / 2, height - 20, 0xFFC0C6D2);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override public void onClose() { minecraft.setScreen(parent); }
}
