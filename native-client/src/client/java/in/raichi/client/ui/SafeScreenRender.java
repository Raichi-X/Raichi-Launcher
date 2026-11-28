package in.raichi.client.ui;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Renderable;
import net.minecraft.client.gui.screens.Screen;

/** Render Raichi screens without triggering Minecraft's shared per-frame blur. */
final class SafeScreenRender {
    private SafeScreenRender() { }

    static void background(GuiGraphics graphics, int width, int height) {
        graphics.fill(0, 0, width, height, 0xE5090C12);
    }

    static void widgets(Screen screen, GuiGraphics graphics, int mouseX, int mouseY, float delta) {
        if (screen instanceof ScrollableClientScreen scrollable) { scrollable.renderScrollableWidgets(graphics, mouseX, mouseY, delta); return; }
        for (var child : screen.children()) {
            if(screen instanceof StudioScreen studio&&child instanceof net.minecraft.client.gui.components.AbstractWidget widget&&studio.isPresentationChrome(widget))continue;
            if (child instanceof Renderable renderable) renderable.render(graphics, mouseX, mouseY, delta);
        }
    }
}
