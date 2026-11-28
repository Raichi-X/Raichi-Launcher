package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.item.ItemStackRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
/** Retain the native glint renderer and texture; an explicit opt-in controls visibility. */
@Mixin(ItemStackRenderState.LayerRenderState.class)
public abstract class GlintVisibilityMixin {
    @ModifyVariable(method="setFoilType",at=@At("HEAD"),argsOnly=true)
    private ItemStackRenderState.FoilType raichi$glint(ItemStackRenderState.FoilType original){return RaichiClient.effectiveEnabled("glint")&&!RaichiClient.CONFIG.glintVisible?ItemStackRenderState.FoilType.NONE:original;}
}
