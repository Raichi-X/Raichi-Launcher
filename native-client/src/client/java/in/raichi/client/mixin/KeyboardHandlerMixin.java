package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import net.minecraft.client.KeyboardHandler;
import net.minecraft.client.input.KeyEvent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Dispatches the configurable studio shortcut before another keybind consumes it. */
@Mixin(KeyboardHandler.class)
public abstract class KeyboardHandlerMixin {
    @Inject(method = "keyPress", at = @At("HEAD"), cancellable = true)
    private void raichi$studioShortcut(long window, int action, KeyEvent event, CallbackInfo callback) {
        if (action == 1 && RaichiClient.handleStudioShortcut(event)) callback.cancel();
        // A held shortcut must not close the screen it has just opened.
        // Repeated key events otherwise reach StudioScreen.keyPressed directly.
        else if (action == 2 && RaichiClient.canHandleStudioShortcut(event)) callback.cancel();
    }
}
