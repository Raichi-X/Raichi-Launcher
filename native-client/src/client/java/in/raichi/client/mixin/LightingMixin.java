package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.world.level.dimension.DimensionType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

/** Raises rendered brightness only. Does not rewrite options, block-light data or status effects. */
@Mixin(LightTexture.class)
public abstract class LightingMixin {
    @WrapOperation(method="updateLightTexture",at=@At(value="INVOKE",target="Lnet/minecraft/world/level/dimension/DimensionType;ambientLight()F"))
    private float raichi$brightness(DimensionType dimension,Operation<Float> original){float ambient=original.call(dimension);return RaichiClient.effectiveEnabled("lighting")?Math.max(ambient,(float)RaichiClient.CONFIG.minimumLight):ambient;}
}
