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
public abstract class ButtonThemeMixin {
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
    // renderContents is ABSTRACT in 1.21.11. Modify the argument of the concrete
    // label helper instead, preserving vanilla scrolling, opacity and hitboxes.
    @ModifyArg(method = "renderDefaultLabel", at = @At(value = "INVOKE", target =
        "Lnet/minecraft/client/gui/components/AbstractButton;renderScrollingStringOverContents(Lnet/minecraft/client/gui/ActiveTextCollector;Lnet/minecraft/network/chat/Component;I)V"), index = 1)
    private net.minecraft.network.chat.Component raichi$buttonLabel(net.minecraft.network.chat.Component message) {
        AbstractWidget widget = (AbstractWidget)(Object)this;
        if (!raichi$ownsButton(widget)) return message;
        return in.raichi.client.ui.NativeMenuText.component(message, true);
    }

    @ModifyArg(method = "renderDefaultLabel", at = @At(value = "INVOKE", target =
        "Lnet/minecraft/client/gui/components/AbstractButton;renderScrollingStringOverContents(Lnet/minecraft/client/gui/ActiveTextCollector;Lnet/minecraft/network/chat/Component;I)V"), index = 2)
    private int raichi$buttonTextColor(int original) {
        AbstractWidget widget = (AbstractWidget)(Object)this;
        if (!raichi$ownsButton(widget)) return original;
        return raichi$alpha(MenuButtonVisuals.text(raichi$kind(widget), widget.active), widget.getAlpha());
    }

    @Inject(method = "renderDefaultSprite", at = @At("HEAD"), cancellable = true)
    private void raichi$buttonSurface(GuiGraphics graphics, CallbackInfo callback) {
        AbstractWidget widget = (AbstractWidget)(Object)this;
        if (widget instanceof in.raichi.client.ui.RaichiButton) { callback.cancel(); return; }
        if (!raichi$ownsButton(widget)) return;
        long now = System.nanoTime();
        raichi$hover.target(widget.isHoveredOrFocused() && widget.active ? 1 : 0);
        double amount = raichi$hover.advance(raichi$animatedAt == 0 ? 0 : (now-raichi$animatedAt)/1_000_000_000.0,
            RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);
        raichi$animatedAt = now;
        var kind = raichi$kind(widget);
        int x=widget.getX(), y=widget.getY(), w=widget.getWidth(), h=widget.getHeight();
        float alpha=widget.getAlpha();
        StudioText.rounded(graphics, x, y+1, w, h, 5, raichi$alpha(0x46000000,alpha));
        StudioText.rounded(graphics, x, y, w, h, 5,
            raichi$alpha(MenuButtonVisuals.surface(kind,widget.active,amount),alpha));
        StudioText.roundedOutline(graphics, x, y, w, h, 5,
            raichi$alpha(MenuButtonVisuals.stroke(kind,widget.active,amount),alpha));
        if(RaichiClient.CONFIG.highContrast&&widget.isFocused())
            StudioText.roundedOutline(graphics,x-2,y-2,w+4,h+4,6,raichi$alpha(0xFFFFFFFF,alpha));
        callback.cancel();
    }

    @org.spongepowered.asm.mixin.Unique
    private static int raichi$alpha(int color, float opacity) {
        return (Math.round((color >>> 24) * opacity) << 24) | (color & 0xFFFFFF);
    }
}
