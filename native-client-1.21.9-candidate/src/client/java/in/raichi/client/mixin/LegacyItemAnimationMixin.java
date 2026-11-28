package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.ItemInHandRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Optional, local first-person animation adjustments. */
@Mixin(ItemInHandRenderer.class)
public abstract class LegacyItemAnimationMixin {
    @ModifyVariable(method="applyItemArmAttackTransform", at=@At("HEAD"), argsOnly=true, ordinal=0)
    private float raichi$swingProgress(float value) {
        if (!RaichiClient.effectiveEnabled("legacy_animations")) return value;
        float t = Math.clamp(value, 0.0f, 1.0f);
        return switch (RaichiClient.CONFIG.legacyAnimationStyle) {
            case "CLASSIC" -> (float) Math.sin(t * (float) Math.PI / 2.0f);
            case "SOFT" -> t * t * (3.0f - 2.0f * t);
            case "SHARP" -> (float) Math.pow(t, 1.35);
            default -> value;
        };
    }

    @ModifyReturnValue(method="shouldInstantlyReplaceVisibleItem", at=@At("RETURN"))
    private boolean raichi$instantSwap(boolean vanilla) {
        return vanilla || RaichiClient.effectiveEnabled("legacy_animations")
            && RaichiClient.CONFIG.legacyInstantItemSwap;
    }
}
