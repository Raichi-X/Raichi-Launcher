package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(AbstractClientPlayer.class)
public abstract class FovEffectsMixin {
    @ModifyReturnValue(method="getFieldOfViewModifier",at=@At("RETURN"))
    private float raichi$effects(float original){return (Object)this==Minecraft.getInstance().player&&RaichiClient.effectiveEnabled("fov")&&!RaichiClient.CONFIG.fovMovementEffects?1:original;}
}
