package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import net.minecraft.client.MouseHandler;
import net.minecraft.client.input.MouseButtonInfo;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MouseHandler.class)
public abstract class MouseHandlerMixin {
    @Inject(method = "onButton", at = @At("HEAD"))
    private void raichi$click(long window, MouseButtonInfo button, int action, CallbackInfo callback) {
        if (action == 1) RaichiClient.recordMouseClick(button.button());
    }
}
