package in.raichi.client.mixin;

import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.DeltaTracker;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;
import org.spongepowered.asm.mixin.gen.Invoker;

@Mixin(Gui.class)
public interface NativeHudPreviewAccess {
    @Invoker("renderScoreboardSidebar") void raichi$scoreboard(GuiGraphics g,DeltaTracker tracker);
    @Invoker("renderTitle") void raichi$title(GuiGraphics g,DeltaTracker tracker);
    @Accessor("subtitleOverlay") net.minecraft.client.gui.components.SubtitleOverlay raichi$audioSubtitles();
    @Accessor("title") Component raichi$titleText();
    @Accessor("titleTime") int raichi$titleTime();
}
