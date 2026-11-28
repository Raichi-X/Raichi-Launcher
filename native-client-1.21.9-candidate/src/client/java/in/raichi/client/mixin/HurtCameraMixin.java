package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.GameRenderer;
import com.mojang.blaze3d.vertex.PoseStack;
import org.joml.Quaternionf;
import org.joml.Quaternionfc;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(GameRenderer.class)
public abstract class HurtCameraMixin {
    @WrapOperation(method="bobHurt",at=@At(value="INVOKE",target="Lcom/mojang/blaze3d/vertex/PoseStack;mulPose(Lorg/joml/Quaternionfc;)V"))
    private void raichi$motion(PoseStack pose,Quaternionfc rotation,Operation<Void> original){
        Quaternionfc adjusted=rotation;if(RaichiClient.effectiveEnabled("hurt_cam"))adjusted=new Quaternionf().slerp(rotation,(float)RaichiClient.CONFIG.hurtCamStrength);
        original.call(pose,adjusted);
    }
}
