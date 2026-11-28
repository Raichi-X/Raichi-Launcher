package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Last-resort menu that deliberately avoids module/HUD/service queries. */
public final class SafeClientMenuScreen extends Screen {
    private final Screen parent;
    private final String reason;

    public SafeClientMenuScreen(Screen parent, Throwable error) {
        super(Component.literal("Raichi Client Safe Mode"));
        this.parent = parent;
        this.reason = error == null ? "Unknown menu error" : error.getClass().getSimpleName();
    }

    @Override
    protected void init() {
        int w = Math.min(220, Math.max(120, width - 40));
        addRenderableWidget(RaichiButton.create(Component.literal("Retry Raichi Client"), b -> {
            try { minecraft.setScreen(new StudioHubScreen(parent,"HUD")); }
            catch (Throwable error) { RaichiClient.reportError("client-menu-safe-retry", error); }
        }).bounds(width / 2 - w / 2, height / 2 + 22, w, 22).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Back to game"), b -> onClose())
            .bounds(width / 2 - w / 2, height / 2 + 48, w, 22).build());
    }

    @Override
    public void render(GuiGraphics g, int mx, int my, float delta) {
        g.fill(0, 0, width, height, 0xE6090C12);
        int w = Math.min(460, Math.max(220, width - 30));
        int x = width / 2 - w / 2, y = height / 2 - 72;
        g.fill(x, y, x + w, y + 132, StudioTheme.PANEL);
        g.renderOutline(x, y, w, 132, 0xFF9A7BFF);
        StudioText.center(g, font, "RAICHI CLIENT SAFE MODE", width / 2, y + 18, 0xFFFFFFFF);
        StudioText.center(g, font, "Menu recovered safely instead of crashing Minecraft.", width / 2, y + 40, 0xFFB9BDD0);
        StudioText.center(g, font, "Reason: " + reason, width / 2, y + 57, 0xFF8F97AA);
        SafeScreenRender.widgets(this, g, mx, my, delta);
    }

    @Override
    public void onClose() { minecraft.setScreen(parent); }
}
