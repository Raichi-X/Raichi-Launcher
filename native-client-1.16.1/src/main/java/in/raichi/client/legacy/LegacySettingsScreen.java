package in.raichi.client.legacy;

import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.text.LiteralText;

final class LegacySettingsScreen extends Screen {
    private static final int PANEL_HEIGHT = 152;
    private final Screen parent;
    private final LegacySettings settings = RaichiLegacyClient.SETTINGS;
    private int panelWidth;
    private int left;
    private int top;
    private ButtonWidget fps;
    private ButtonWidget coordinates;
    private boolean saveFailed;

    LegacySettingsScreen(Screen parent) {
        super(new LiteralText("Raichi Client"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        panelWidth = Math.min(304, width - 12);
        left = (width - panelWidth) / 2;
        top = (height - PANEL_HEIGHT) / 2;
        int contentWidth = panelWidth - 28;
        int buttonWidth = (contentWidth - 6) / 2;

        fps = addButton(new ButtonWidget(left + 14, top + 47, contentWidth, 20, label("FPS", settings.showFps), button -> {
            settings.showFps = !settings.showFps;
            saveFailed = !settings.save();
            refreshControls();
        }));
        coordinates = addButton(new ButtonWidget(left + 14, top + 73, contentWidth, 20,
                label("Coordinates", settings.showCoordinates), button -> {
            settings.showCoordinates = !settings.showCoordinates;
            saveFailed = !settings.save();
            refreshControls();
        }));
        addButton(new ButtonWidget(left + 14, top + 118, buttonWidth, 20, new LiteralText("Reset to defaults"), button -> {
            saveFailed = !settings.reset();
            refreshControls();
        }));
        addButton(new ButtonWidget(left + 20 + buttonWidth, top + 118, contentWidth - 6 - buttonWidth, 20,
                new LiteralText("Done"), button -> onClose()));
    }

    @Override
    public void render(MatrixStack matrices, int mouseX, int mouseY, float delta) {
        renderBackground(matrices);
        fill(matrices, left, top, left + panelWidth, top + PANEL_HEIGHT, 0xee191622);
        fill(matrices, left, top, left + panelWidth, top + 2, RaichiLegacyClient.ACCENT);
        textRenderer.drawWithShadow(matrices, title.getString(), left + 14, top + 13, RaichiLegacyClient.FOREGROUND);
        textRenderer.drawWithShadow(matrices, "HUD", left + 14, top + 29, RaichiLegacyClient.MUTED);
        if (saveFailed) {
            textRenderer.drawWithShadow(matrices, "Settings could not be saved", left + 14, top + 100, 0xffffb8c5);
        }
        super.render(matrices, mouseX, mouseY, delta);
    }

    @Override
    public void onClose() {
        client.openScreen(parent);
    }

    private void refreshControls() {
        fps.setMessage(label("FPS", settings.showFps));
        coordinates.setMessage(label("Coordinates", settings.showCoordinates));
    }

    private static LiteralText label(String name, boolean enabled) {
        return new LiteralText(name + (enabled ? ": On" : ": Off"));
    }
}
