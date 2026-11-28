package in.raichi.client.mixin;
import in.raichi.client.cosmetic.CosmeticLayer;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(PlayerModel.class)
public abstract class CosmeticPoseMixin {
    @Inject(method="setupAnim(Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;)V",at=@At("RETURN"))
    private void raichi$emote(AvatarRenderState state,CallbackInfo ci){CosmeticLayer.animate((PlayerModel)(Object)this,state);in.raichi.client.cosmetic.SkinVoxelLayer.hideOriginal((PlayerModel)(Object)this,state);}
}
