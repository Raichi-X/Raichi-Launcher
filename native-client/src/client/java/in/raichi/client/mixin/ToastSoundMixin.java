package in.raichi.client.mixin;
import in.raichi.client.tools.ToastAppearance;
import net.minecraft.client.gui.components.toasts.Toast;
import net.minecraft.client.sounds.SoundManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(Toast.Visibility.class)
abstract class ToastSoundMixin {
    @Inject(method="playSound",at=@At("HEAD"),cancellable=true)
    private void raichi$toastSound(SoundManager sounds,CallbackInfo ci){if(!ToastAppearance.sound())ci.cancel();}
}
