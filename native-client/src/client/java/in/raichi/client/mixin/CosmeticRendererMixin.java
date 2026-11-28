package in.raichi.client.mixin;
import in.raichi.client.cosmetic.CosmeticLayer;
import in.raichi.client.cosmetic.Cosmetics;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(LivingEntityRenderer.class)
public abstract class CosmeticRendererMixin {
    @Shadow protected abstract boolean addLayer(RenderLayer layer);
    @Inject(method="<init>",at=@At("RETURN"))
    private void raichi$layer(CallbackInfo ci){if((Object)this instanceof AvatarRenderer<?> renderer){addLayer(new CosmeticLayer(renderer));addLayer(new in.raichi.client.cosmetic.SkinVoxelLayer(renderer));}}
}
