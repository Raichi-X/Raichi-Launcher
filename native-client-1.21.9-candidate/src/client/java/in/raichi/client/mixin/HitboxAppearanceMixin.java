package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.HitboxAppearance;
import in.raichi.client.visual.LegacyHitboxStyleAccess;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.entity.state.HitboxesRenderState;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Capture the per-entity preference on Minecraft's existing F3+B render state. */
@Mixin(EntityRenderer.class)
public abstract class HitboxAppearanceMixin {
    @ModifyReturnValue(method="extractHitboxes(Lnet/minecraft/world/entity/Entity;FZ)Lnet/minecraft/client/renderer/entity/state/HitboxesRenderState;",at=@At("RETURN"))
    private HitboxesRenderState raichi$style(HitboxesRenderState state,Entity entity,float partial,boolean server){
        if(state!=null&&!server&&RaichiClient.effectiveEnabled("hitboxes"))
            ((LegacyHitboxStyleAccess)(Object)state).raichi$setLegacyHitboxStyle(HitboxAppearance.legacyStyle(entity));
        return state;
    }
}
