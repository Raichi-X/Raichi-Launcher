package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.ui.NativeTabVisuals;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.TabButton;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;


/** Only surface/label calls change; native tab routing, focus, narration and cursor calls still execute. */
@Mixin(TabButton.class)
public abstract class NativeMenuTabThemeMixin {
    @Unique private final NativeTabVisuals raichi$visuals=new NativeTabVisuals();

    @WrapOperation(method="renderWidget",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIII)V"))
    private void raichi$surface(GuiGraphics g,com.mojang.blaze3d.pipeline.RenderPipeline pipeline,net.minecraft.resources.Identifier sprite,int x,int y,int width,int height,Operation<Void> original){
        var tab=(TabButton)(Object)this;
        if(!NativeTabVisuals.enabled(tab)){original.call(g,pipeline,sprite,x,y,width,height);return;}
        raichi$visuals.draw(g,tab);
    }

    @Inject(method={"renderMenuBackground","renderFocusUnderline"},at=@At("HEAD"),cancellable=true)
    private void raichi$nativeDecoration(CallbackInfo ci){
        if(NativeTabVisuals.enabled((TabButton)(Object)this))ci.cancel();
    }

    @WrapOperation(method="renderLabel",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/ActiveTextCollector;acceptScrollingWithDefaultCenter(Lnet/minecraft/network/chat/Component;IIII)V"))
    private void raichi$label(net.minecraft.client.gui.ActiveTextCollector collector,Component text,int left,int right,int top,int bottom,Operation<Void> original){
        var tab=(TabButton)(Object)this;
        if(!NativeTabVisuals.enabled(tab)){original.call(collector,text,left,right,top,bottom);return;}
        original.call(collector,NativeTabVisuals.label(tab,text),tab.getX()+7,tab.getRight()-7,tab.getY(),tab.getBottom()-1);
    }
}
