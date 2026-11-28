package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.ItemPhysicsState;
import net.minecraft.client.renderer.entity.ItemEntityRenderer;
import net.minecraft.client.renderer.entity.state.ItemEntityRenderState;
import net.minecraft.world.entity.item.ItemEntity;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import org.joml.Quaternionfc;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Render transforms only; native models, stack counts, resource packs and pickup physics remain original. */
@Mixin(ItemEntityRenderer.class)
public abstract class ItemPhysicsMixin {
 @Inject(method="extractRenderState(Lnet/minecraft/world/entity/item/ItemEntity;Lnet/minecraft/client/renderer/entity/state/ItemEntityRenderState;F)V",at=@At("RETURN"))
 private void raichi$ground(ItemEntity entity,ItemEntityRenderState state,float delta,CallbackInfo ci){((ItemPhysicsState)state).raichi$grounded(entity.onGround());if(RaichiClient.effectiveEnabled("item_physics"))((ItemPhysicsState)state).raichi$motion(in.raichi.client.visual.DroppedItemMotion.sample(entity,delta));}
 @WrapOperation(method="submit(Lnet/minecraft/client/renderer/entity/state/ItemEntityRenderState;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/SubmitNodeCollector;Lnet/minecraft/client/renderer/state/CameraRenderState;)V",at=@At(value="INVOKE",target="Lcom/mojang/blaze3d/vertex/PoseStack;translate(FFF)V"))
 private void raichi$rest(PoseStack pose,float x,float y,float z,Operation<Void> original,ItemEntityRenderState state){
  if(RaichiClient.effectiveEnabled("item_physics")&&((ItemPhysicsState)state).raichi$grounded()){var bounds=state.item.getModelBoundingBox();var item=(ItemPhysicsState)state;var motion=RaichiClient.CONFIG.itemPhysicsMode.equals("SPIN")?new in.raichi.client.visual.DroppedItemMotion.Pose(0,90,0):item.raichi$motion();y=in.raichi.client.visual.DroppedItemMotion.groundHeight(bounds,motion,RaichiClient.CONFIG.droppedItemScale);}
  original.call(pose,x,y,z);
 }
 @WrapOperation(method="submit(Lnet/minecraft/client/renderer/entity/state/ItemEntityRenderState;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/SubmitNodeCollector;Lnet/minecraft/client/renderer/state/CameraRenderState;)V",at=@At(value="INVOKE",target="Lcom/mojang/blaze3d/vertex/PoseStack;mulPose(Lorg/joml/Quaternionfc;)V"))
 private void raichi$spin(PoseStack pose,Quaternionfc rotation,Operation<Void> original,ItemEntityRenderState state){
  if(RaichiClient.presentationEnabled("flat_items")){original.call(pose,net.minecraft.client.Minecraft.getInstance().gameRenderer.getMainCamera().rotation());pose.scale(1,1,.001f);return;}
  if(!RaichiClient.effectiveEnabled("item_physics")){original.call(pose,rotation);return;}
  var c=RaichiClient.CONFIG;boolean ground=((ItemPhysicsState)state).raichi$grounded();
  if(!c.itemPhysicsMode.equals("SPIN")){var motion=((ItemPhysicsState)state).raichi$motion();pose.mulPose(Axis.YP.rotationDegrees(motion.yaw()));pose.mulPose(Axis.XP.rotationDegrees(motion.pitch()));pose.mulPose(Axis.ZP.rotationDegrees(motion.roll()));pose.scale((float)c.droppedItemScale,(float)c.droppedItemScale,(float)c.droppedItemScale);return;}
  if(ground){original.call(pose,Axis.YP.rotation((state.seed%360)*(float)Math.PI/180));pose.mulPose(Axis.XP.rotationDegrees(90));}
  else{original.call(pose,rotation);if(!c.reducedMotion)pose.mulPose(Axis.XP.rotationDegrees((float)(state.ageInTicks*c.itemPhysicsSpin*5)));}
  pose.scale((float)c.droppedItemScale,(float)c.droppedItemScale,(float)c.droppedItemScale);
 }
}
