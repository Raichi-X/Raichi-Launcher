package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.Gui;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Observe action-bar messages without cancelling vanilla or another mod's render hooks. */
@Mixin(Gui.class)
public abstract class GuiMixin {
    @Inject(method="render",at=@At("HEAD"))
    private void raichi$studioWorldSnapshot(net.minecraft.client.gui.GuiGraphics graphics,net.minecraft.client.DeltaTracker tracker,CallbackInfo ci){
        in.raichi.client.creator.PositionalAudio.frame();
        in.raichi.client.visual.SceneComposition.render(graphics);
        in.raichi.client.ui.StudioBackdrop.captureIfRequested();
        in.raichi.client.hud.HudBlur.captureIfNeeded();
    }
    @Inject(method = "setOverlayMessage", at = @At("HEAD"))
    private void raichi$captureActionBar(Component message, boolean tinted, CallbackInfo ci) {
        RaichiClient.ACTION_BAR.capture(message, tinted);
    }
}
