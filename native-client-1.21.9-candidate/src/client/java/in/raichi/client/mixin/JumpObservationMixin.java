package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Observes the native jump, including auto-jump; movement and packets remain original. */
@Mixin(LivingEntity.class)
public abstract class JumpObservationMixin {
    @Inject(method="jumpFromGround",at=@At("RETURN"))
    private void raichi$jump(CallbackInfo ci){if((Object)this==Minecraft.getInstance().player)RaichiClient.MOTION.beginJump();}
}
