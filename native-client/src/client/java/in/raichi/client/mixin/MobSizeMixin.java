package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.MobScaleState;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.monster.Enemy;
import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(LivingEntityRenderer.class)
public abstract class MobSizeMixin {
    @Inject(method="extractRenderState(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;F)V",at=@At("TAIL"))
    private void raichi$state(LivingEntity entity,LivingEntityRenderState state,float partial,CallbackInfo ci){
        float size=1;var c=RaichiClient.CONFIG;
        if(entity instanceof Mob&&RaichiClient.effectiveEnabled("mob_size")&&(!(entity instanceof Enemy)?c.mobScaleCreatures:c.mobScaleHostile)
            &&(c.mobScaleRidden||Minecraft.getInstance().player==null||!entity.hasPassenger(Minecraft.getInstance().player)))size=(float)c.mobScale;
        ((MobScaleState)state).raichi$mobScale(size);
    }
    @WrapOperation(method="submit",at=@At(value="INVOKE",target="Lnet/minecraft/client/renderer/entity/LivingEntityRenderer;scale(Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;Lcom/mojang/blaze3d/vertex/PoseStack;)V"))
    private void raichi$afterNativeScale(LivingEntityRenderer<?,?,?> renderer,LivingEntityRenderState state,PoseStack pose,Operation<Void> original){
        original.call(renderer,state,pose);float size=((MobScaleState)state).raichi$mobScale();if(size!=1)pose.scale(size,size,size);
    }
}
