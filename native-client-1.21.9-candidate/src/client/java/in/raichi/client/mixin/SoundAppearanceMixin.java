package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.visual.SoundAppearance;
import net.minecraft.client.resources.sounds.SoundInstance;
import net.minecraft.client.sounds.SoundEngine;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Modify the original event gain before Minecraft's category/master limits, including looping ticks. */
@Mixin(SoundEngine.class)
public abstract class SoundAppearanceMixin {
    @WrapOperation(method="*",at=@At(value="INVOKE",target="Lnet/minecraft/client/resources/sounds/SoundInstance;getVolume()F"))
    private float raichi$eventVolume(SoundInstance sound,Operation<Float> original){return SoundAppearance.volume(sound,original.call(sound));}
    @WrapOperation(method="calculatePitch",at=@At(value="INVOKE",target="Lnet/minecraft/client/resources/sounds/SoundInstance;getPitch()F"))
    private float raichi$eventPitch(SoundInstance sound,Operation<Float> original){return SoundAppearance.pitch(sound,original.call(sound));}
}
