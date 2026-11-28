package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import in.raichi.client.visual.LegacyHitboxStyleAccess;
import in.raichi.client.visual.LegacyWorldLines;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.SubmitNodeCollection;
import net.minecraft.client.renderer.entity.state.HitboxesRenderState;
import net.minecraft.client.renderer.feature.HitboxFeatureRenderer;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Render opted-in client boxes with the older line layers. Server debug boxes still use Minecraft. */
@Mixin(HitboxFeatureRenderer.class)
public abstract class LegacyHitboxRendererMixin {
    @Inject(method="render",at=@At("HEAD"))
    private void raichi$drawStyledBoxes(SubmitNodeCollection submits,MultiBufferSource.BufferSource buffers,CallbackInfo ci){
        for(var submit:submits.getHitboxSubmits()){
            var state=submit.hitboxesRenderState();
            var style=((LegacyHitboxStyleAccess)(Object)state).raichi$legacyHitboxStyle();
            if(style==null||!style.visible())continue;
            var poses=new PoseStack();poses.mulPose(submit.pose());
            boolean body=true;
            for(var box:state.hitboxes()){
                poses.pushPose();
                poses.translate(box.offsetX(),box.offsetY(),box.offsetZ());
                int nativeColor=0xFF000000|(Math.round(box.red()*255)<<16)|(Math.round(box.green()*255)<<8)|Math.round(box.blue()*255);
                int color=body&&style.bodyColor()!=null?style.bodyColor():nativeColor;
                LegacyWorldLines.box(poses,buffers,new AABB(box.x0(),box.y0(),box.z0(),box.x1(),box.y1(),box.z1()),Vec3.ZERO,color,body?style.width():2.5,0);
                poses.popPose();body=false;
            }
            if(style.lookVector()){
                var eye=new Vec3(0,submit.entityRenderState().eyeHeight,0);
                LegacyWorldLines.line(poses,buffers,eye,eye.add(state.viewX()*2,state.viewY()*2,state.viewZ()*2),Vec3.ZERO,0xFF0000FF,2.5);
            }
        }
    }
    @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/renderer/feature/HitboxFeatureRenderer;renderHitboxesAndViewVector(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/entity/state/HitboxesRenderState;Lcom/mojang/blaze3d/vertex/VertexConsumer;F)V",ordinal=0))
    private void raichi$skipStyledVanillaDraw(PoseStack poses,HitboxesRenderState state,VertexConsumer consumer,float eyeHeight,Operation<Void> original){
        if(((LegacyHitboxStyleAccess)(Object)state).raichi$legacyHitboxStyle()==null)original.call(poses,state,consumer,eyeHeight);
    }
}
