package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.tools.IdleHudController;
import in.raichi.client.tools.IdleHudPolicy.Group;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Gui.class)
public abstract class IdleHudMixin {
    @Inject(method="render",at=@At("HEAD"))
    private void raichi$observeIdle(GuiGraphics graphics,DeltaTracker tracker,CallbackInfo ci){IdleHudController.observe();}
    @WrapMethod(method="renderArmor")
    private static void raichi$idleArmor(GuiGraphics g,Player player,int bottom,int rows,int spacing,int x,Operation<Void> original){int y=bottom-(rows-1)*spacing-10;IdleHudController.render(g,Group.HEALTH_ARMOR,y-2,y+12,()->original.call(g,player,bottom,rows,spacing,x));}
    @WrapMethod(method="renderHearts")
    private void raichi$idleHearts(GuiGraphics g,Player player,int x,int bottom,int spacing,int regeneration,float maxHealth,int health,int displayHealth,int absorption,boolean blink,Operation<Void> original){int rows=Math.max(1,(int)Math.ceil((maxHealth+absorption)/20.0));int top=bottom-(rows-1)*spacing-3;IdleHudController.render(g,Group.HEALTH_ARMOR,top,bottom+12,()->original.call(g,player,x,bottom,spacing,regeneration,maxHealth,health,displayHealth,absorption,blink));}
    @WrapMethod(method="renderFood")
    private void raichi$idleFood(GuiGraphics g,Player player,int y,int right,Operation<Void> original){IdleHudController.render(g,Group.FOOD_AIR,y-3,y+12,()->original.call(g,player,y,right));}
    @WrapMethod(method="renderAirBubbles")
    private void raichi$idleAir(GuiGraphics g,Player player,int vehicleHearts,int y,int right,Operation<Void> original){IdleHudController.render(g,Group.FOOD_AIR,0,g.guiHeight(),()->original.call(g,player,vehicleHearts,y,right));}
    @WrapMethod(method="renderItemHotbar")
    private void raichi$idleHotbar(GuiGraphics g,DeltaTracker tracker,Operation<Void> original){IdleHudController.render(g,Group.HOTBAR_XP,g.guiHeight()-40,g.guiHeight(),()->original.call(g,tracker));}
    @WrapMethod(method="renderSelectedItemName")
    private void raichi$idleSelectedName(GuiGraphics g,Operation<Void> original){IdleHudController.render(g,Group.HOTBAR_XP,g.guiHeight()-78,g.guiHeight()-35,()->original.call(g));}
    @WrapOperation(method="renderHotbarAndDecorations",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/contextualbar/ContextualBarRenderer;renderExperienceLevel(Lnet/minecraft/client/gui/GuiGraphics;Lnet/minecraft/client/gui/Font;I)V"))
    private void raichi$idleExperienceLevel(GuiGraphics g,net.minecraft.client.gui.Font font,int level,Operation<Void> original){IdleHudController.render(g,Group.HOTBAR_XP,g.guiHeight()-40,g.guiHeight()-24,()->original.call(g,font,level));}
}
