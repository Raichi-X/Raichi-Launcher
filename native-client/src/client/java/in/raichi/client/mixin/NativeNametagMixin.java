package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.hud.NametagPresentation;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.entity.state.EntityRenderState;
import net.minecraft.client.renderer.state.CameraRenderState;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.world.entity.Entity;
import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(EntityRenderer.class)
public abstract class NativeNametagMixin {
    @Inject(method="extractRenderState",at=@At("RETURN"))
    private void raichi$tag(Entity entity,EntityRenderState state,float partialTick,CallbackInfo ci){NametagPresentation.extract(entity,state);}
    @WrapMethod(method="submitNameTag")
    private void raichi$scope(EntityRenderState state,PoseStack pose,SubmitNodeCollector collector,CameraRenderState camera,Operation<Void> original){NametagPresentation.submit(state,()->original.call(state,pose,collector,camera));}
}
