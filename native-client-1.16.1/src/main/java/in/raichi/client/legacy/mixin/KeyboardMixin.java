package in.raichi.client.legacy.mixin;

import in.raichi.client.legacy.RaichiLegacyClient;
import net.minecraft.client.Keyboard;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Keyboard.class)
abstract class KeyboardMixin {
    @Inject(method = "onKey", at = @At("HEAD"), cancellable = true)
    private void raichi$openSettings(long window, int key, int scancode, int action, int modifiers, CallbackInfo callback) {
        if (RaichiLegacyClient.handleSettingsKey(window, key, action)) {
            callback.cancel();
        }
    }
}
