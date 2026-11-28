package in.raichi.client.mixin;
import in.raichi.client.visual.HitboxAppearance;
import in.raichi.client.visual.LegacyHitboxStyleAccess;
import net.minecraft.client.renderer.entity.state.HitboxesRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
@Mixin(HitboxesRenderState.class)
public abstract class LegacyHitboxStyleMixin implements LegacyHitboxStyleAccess {
    @Unique private HitboxAppearance.LegacyStyle raichi$style;
    @Override public void raichi$setLegacyHitboxStyle(HitboxAppearance.LegacyStyle style){raichi$style=style;}
    @Override public HitboxAppearance.LegacyStyle raichi$legacyHitboxStyle(){return raichi$style;}
}
