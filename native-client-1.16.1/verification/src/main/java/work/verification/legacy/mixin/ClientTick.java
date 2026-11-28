package work.verification.legacy.mixin;

import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import work.verification.legacy.LegacyVerify;

@Mixin(MinecraftClient.class)
abstract class ClientTick {
    @Inject(method = "tick", at = @At("TAIL"))
    private void raichi$verify(CallbackInfo callback) { LegacyVerify.tick((MinecraftClient)(Object)this); }
}
