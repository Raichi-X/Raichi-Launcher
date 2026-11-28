package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.DeltaTracker;
import net.minecraft.world.scores.Objective;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(Gui.class)
public abstract class NativeHudMixin {
    @org.spongepowered.asm.mixin.Shadow private Component title;
    @org.spongepowered.asm.mixin.Shadow private Component subtitle;
    @WrapMethod(method="displayScoreboardSidebar")
    private void raichi$sidebar(GuiGraphics g,Objective objective,Operation<Void> original){NativeHudPresentation.renderScoreboard(g,objective,()->original.call(g,objective));}
    @WrapMethod(method="renderTitle")
    private void raichi$titles(GuiGraphics g,DeltaTracker tracker,Operation<Void> original){NativeHudPresentation.renderTitles(g,title,subtitle,()->original.call(g,tracker));}
    @WrapOperation(method="displayScoreboardSidebar",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;fill(IIIII)V"))
    private void raichi$background(GuiGraphics g,int x1,int y1,int x2,int y2,int color,Operation<Void> original){
        if(!NativeHudPresentation.active("scoreboard")){original.call(g,x1,y1,x2,y2,color);return;}
        // The original primitive still executes, preserving injected callbacks.
        original.call(g,x1,y1,x2,y2,0);
    }
}
