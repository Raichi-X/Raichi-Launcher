package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.RaichiClient;
import in.raichi.client.hud.NametagPresentation;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Options;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(targets="net.minecraft.client.renderer.feature.NameTagFeatureRenderer$Storage")
public abstract class NametagStorageMixin {
    @WrapOperation(method="add",at=@At(value="INVOKE",target="Lcom/mojang/blaze3d/vertex/PoseStack;scale(FFF)V"))
    private void raichi$scale(PoseStack pose,float x,float y,float z,Operation<Void> original){float factor=NametagPresentation.submitting()?(float)RaichiClient.CONFIG.nametagScale:1;original.call(pose,x*factor,y*factor,z*factor);}
    @WrapOperation(method="add",at=@At(value="INVOKE",target="Lnet/minecraft/client/Options;getBackgroundOpacity(F)F"))
    private float raichi$background(Options options,float fallback,Operation<Float> original){float opacity=original.call(options,fallback);return NametagPresentation.submitting()?(float)RaichiClient.CONFIG.nametagBackgroundOpacity:opacity;}
}
