package in.raichi.client.ui;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.Renderable;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import java.util.IdentityHashMap;

/** Keeps settings reachable at Minecraft's larger GUI scales. */
public abstract class ScrollableClientScreen extends Screen {
    private final IdentityHashMap<AbstractWidget, Integer> originalY = new IdentityHashMap<>();
    private int scroll, maxScroll;
    protected ScrollableClientScreen(Component title) { super(title); }
    private static boolean footer(AbstractWidget w) { return w.getMessage().getString().equalsIgnoreCase("Done") || w.getMessage().getString().equalsIgnoreCase("Back") || w.getMessage().getString().equalsIgnoreCase("OPEN HUD STUDIO"); }
    final void renderScrollableWidgets(GuiGraphics graphics, int mouseX, int mouseY, float delta) {
        originalY.keySet().removeIf(w -> !children().contains(w));
        int minY = Integer.MAX_VALUE, last = 0;
        for (var child : children()) if (child instanceof AbstractWidget w && !footer(w)) {
            int y = originalY.computeIfAbsent(w, ignored -> w.getY());
            minY = Math.min(minY, y); last = Math.max(last, y + w.getHeight());
        }
        int shift = minY == Integer.MAX_VALUE ? 0 : Math.max(0, 52 - minY);
        int bottom = Math.max(74, height - 56);
        maxScroll = Math.max(0, last + shift - bottom);
        scroll = Math.max(0, Math.min(maxScroll, scroll));
        graphics.enableScissor(4, 52, width - 4, bottom);
        try {
            for (var child : children()) if (child instanceof AbstractWidget w && !footer(w)) {
                w.setY(originalY.get(w) + shift - scroll);
                w.visible = w.getY() >= 52 && w.getBottom() <= bottom;
                if (w.visible) w.render(graphics, mouseX, mouseY, delta);
            }
        } finally { graphics.disableScissor(); }
        for (var child : children()) if (child instanceof AbstractWidget w && footer(w)) {
            w.setY(height - w.getHeight() - 8); w.render(graphics, mouseX, mouseY, delta);
        }
        if (maxScroll > 0) {
            graphics.fill(width - 5, 52, width - 3, bottom, 0xFF263247);
            int thumb = Math.max(12, (bottom - 52) * (bottom - 52) / Math.max(1, last + shift - 52));
            int y = 52 + (bottom - 52 - thumb) * scroll / maxScroll;
            graphics.fill(width - 5, y, width - 3, y + thumb, 0xFF9A7BFF);
        }
    }
    @Override public boolean mouseScrolled(double x, double y, double horizontal, double vertical) {
        if (maxScroll > 0 && vertical != 0) { scroll = Math.max(0, Math.min(maxScroll, scroll - (int)Math.round(vertical * 22))); return true; }
        return super.mouseScrolled(x, y, horizontal, vertical);
    }
}
