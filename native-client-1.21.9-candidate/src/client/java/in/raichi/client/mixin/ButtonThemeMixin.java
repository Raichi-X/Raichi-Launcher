package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.ui.StudioText;
import in.raichi.client.ui.MenuButtonVisuals;
import in.raichi.client.ui.SmoothValue;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractButton;
import net.minecraft.client.gui.components.AbstractWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Changes the standard button surface while preserving its contents and behavior. */
@Mixin(AbstractButton.class)
public abstract class ButtonThemeMixin extends AbstractWidget {
    protected ButtonThemeMixin(int x,int y,int width,int height,net.minecraft.network.chat.Component message){super(x,y,width,height,message);}
    @org.spongepowered.asm.mixin.Unique
    private boolean raichi$ownsButton(AbstractWidget widget) {
        var screen = net.minecraft.client.Minecraft.getInstance().screen;
        var contents = widget.getMessage().getContents();
        String key = contents instanceof net.minecraft.network.chat.contents.TranslatableContents translated
            ? translated.getKey() : "";
        return !RaichiClient.CONFIG.vanillaLook && RaichiClient.CONFIG.premiumGameButtons
            && in.raichi.client.compat.MinecraftInterfaceOwnership.mayStyleNativeButton(
                RaichiClient.CONFIG.styleVanillaMenus, screen, widget, key);
    }
    @org.spongepowered.asm.mixin.Unique
    private final SmoothValue raichi$hover = new SmoothValue();
    @org.spongepowered.asm.mixin.Unique
    private long raichi$animatedAt;

    @org.spongepowered.asm.mixin.Unique
    private MenuButtonVisuals.Kind raichi$kind(AbstractWidget widget) {
        if(widget.getClass().getName().equals("com.terraformersmc.modmenu.gui.widget.ModMenuButtonWidget"))return MenuButtonVisuals.Kind.SECONDARY;
        var content = widget.getMessage().getContents();
        return MenuButtonVisuals.kind(content instanceof net.minecraft.network.chat.contents.TranslatableContents translated
            ? translated.getKey() : "");
    }
    // 1.21.10 keeps its native scrolling label in renderString. Its geometry,
    // keyboard handling, narration and cursor still belong to Minecraft.
    @Inject(method="renderString",at=@At("HEAD"),cancellable=true)
    private void raichi$buttonLabel(GuiGraphics graphics,net.minecraft.client.gui.Font font,int originalColor,CallbackInfo callback){
        AbstractWidget widget=(AbstractWidget)(Object)this;
        if(!raichi$ownsButton(widget))return;
        int color=raichi$alpha(MenuButtonVisuals.text(raichi$kind(widget),widget.active),((WidgetOpacityAccess)(Object)widget).raichi$widgetAlpha());
        renderScrollingString(graphics,font,in.raichi.client.ui.NativeMenuText.component(widget.getMessage(),true),widget.getX()+2,widget.getY(),widget.getRight()-2,widget.getBottom(),color);
        callback.cancel();
    }

    @com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation(method="renderWidget",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/ResourceLocation;IIIII)V"))
    private void raichi$buttonSurface(GuiGraphics graphics,com.mojang.blaze3d.pipeline.RenderPipeline pipeline,net.minecraft.resources.ResourceLocation sprite,int x,int y,int width,int height,int tint,com.llamalad7.mixinextras.injector.wrapoperation.Operation<Void> original) {
        AbstractWidget widget = (AbstractWidget)(Object)this;
        if (widget instanceof in.raichi.client.ui.RaichiButton) return;
        if (!raichi$ownsButton(widget)) { original.call(graphics,pipeline,sprite,x,y,width,height,tint); return; }
        long now = System.nanoTime();
        raichi$hover.target(widget.isHoveredOrFocused() && widget.active ? 1 : 0);
        double amount = raichi$hover.advance(raichi$animatedAt == 0 ? 0 : (now-raichi$animatedAt)/1_000_000_000.0,
            RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);
        raichi$animatedAt = now;
        var kind = raichi$kind(widget);
        int w=width,h=height;
        float alpha=((in.raichi.client.mixin.WidgetOpacityAccess)(Object)widget).raichi$widgetAlpha();
        StudioText.rounded(graphics, x, y+1, w, h, 5, raichi$alpha(0x46000000,alpha));
        StudioText.rounded(graphics, x, y, w, h, 5,
            raichi$alpha(MenuButtonVisuals.surface(kind,widget.active,amount),alpha));
        StudioText.roundedOutline(graphics, x, y, w, h, 5,
            raichi$alpha(MenuButtonVisuals.stroke(kind,widget.active,amount),alpha));
        if(RaichiClient.CONFIG.highContrast&&widget.isFocused())
            StudioText.roundedOutline(graphics,x-2,y-2,w+4,h+4,6,raichi$alpha(0xFFFFFFFF,alpha));
    }

    @org.spongepowered.asm.mixin.Unique
    private static int raichi$alpha(int color, float opacity) {
        return (Math.round((color >>> 24) * opacity) << 24) | (color & 0xFFFFFF);
    }
}
