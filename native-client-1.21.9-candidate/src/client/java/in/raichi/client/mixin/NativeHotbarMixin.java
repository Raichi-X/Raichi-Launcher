package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.*;
import com.mojang.blaze3d.pipeline.RenderPipeline;
import in.raichi.client.visual.NativeHotbar;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Wrap only the native hotbar pass and its own sprite calls. No item stacks or input are changed. */
@Mixin(Gui.class)
public abstract class NativeHotbarMixin {
    @WrapMethod(method="renderItemHotbar")
    private void raichi$geometry(GuiGraphics graphics,DeltaTracker tracker,Operation<Void> original){if(!NativeHotbar.enabled()){original.call(graphics,tracker);return;}NativeHotbar.begin(graphics);try{original.call(graphics,tracker);}finally{graphics.pose().popMatrix();}}
    @WrapOperation(method="renderItemHotbar",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/ResourceLocation;IIII)V"))
    private void raichi$surface(GuiGraphics g,RenderPipeline pipeline,ResourceLocation sprite,int x,int y,int w,int h,Operation<Void> original){if(NativeHotbar.surface(g,sprite,x,y,w,h))return;int tint=NativeHotbar.tint(sprite);if(tint==-1)original.call(g,pipeline,sprite,x,y,w,h);else g.blitSprite(pipeline,sprite,x,y,w,h,tint);}
}
