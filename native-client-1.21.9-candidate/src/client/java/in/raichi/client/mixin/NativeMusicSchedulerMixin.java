package in.raichi.client.mixin;
import net.minecraft.client.sounds.MusicManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.*;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Pause only the automatic music scheduler while an explicitly started owned track is active. */
@Mixin(MusicManager.class)
public abstract class NativeMusicSchedulerMixin {
    @Inject(method="tick",at=@At("HEAD"),cancellable=true)
    private void raichi$manualMusic(CallbackInfo ci){if(in.raichi.client.creator.NativeMusic.active())ci.cancel();}
}
