package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Camera;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Applies Raichi zoom to the rendered FOV without rewriting Minecraft's FOV option every tick. */
@Mixin(GameRenderer.class)
public abstract class GameRendererMixin {
    @Inject(method = "render", at = @At("HEAD"))
    private void raichi$sampleFrame(net.minecraft.client.DeltaTracker tracker, boolean renderLevel,
            org.spongepowered.asm.mixin.injection.callback.CallbackInfo callback) {
        var mc=net.minecraft.client.Minecraft.getInstance();
        if (mc.player != null && mc.isWindowActive() && renderLevel
            && !mc.isPaused()) RaichiClient.PERF.frame();
        else RaichiClient.PERF.pause();
    }

    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void raichi$applyZoom(Camera camera, float partialTicks, boolean applyEffects, CallbackInfoReturnable<Float> cir) {
        if (!applyEffects) return;
        float base=cir.getReturnValue();
        if(RaichiClient.effectiveEnabled("fov"))base=(float)Math.max(1,Math.min(175,base*RaichiClient.CONFIG.fovMultiplier));
        float progress = Math.max(0.0f, Math.min(1.0f, RaichiClient.zoomProgress()));
        if (progress <= 0.0001f) {if(base!=cir.getReturnValue())cir.setReturnValue(base);return;}
        float eased = progress * progress * (3.0f - 2.0f * progress);
        double multiplier = 1.0 + (RaichiClient.zoomFactor() - 1.0) * eased;
        cir.setReturnValue((float) Math.max(1.0, base / Math.max(1.0, multiplier)));
    }
}
