package in.raichi.client.mixin;
import in.raichi.client.cosmetic.Cosmetics;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Coerce;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(AvatarRenderer.class)
public abstract class CosmeticCapeMixin {
    @Inject(method="extractRenderState(Lnet/minecraft/world/entity/Avatar;Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;F)V",at=@At("RETURN"))
    private void raichi$cape(@Coerce Object entity,AvatarRenderState state,float delta,CallbackInfo ci){Cosmetics.networkSkin(state,entity);Cosmetics.localSkin(state);Cosmetics.cape(state);}
}
