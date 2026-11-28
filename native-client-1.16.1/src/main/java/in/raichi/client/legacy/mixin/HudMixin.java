package in.raichi.client.legacy.mixin;

import in.raichi.client.legacy.RaichiLegacyClient;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.util.math.MatrixStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(InGameHud.class)
abstract class HudMixin {
    @Inject(method = "render", at = @At("TAIL"))
    private void raichi$renderHud(MatrixStack matrices, float tickDelta, CallbackInfo callback) {
        RaichiLegacyClient.renderHud(matrices);
    }
}
