package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.TntRenderer;
import net.minecraft.client.renderer.entity.state.TntRenderState;
import net.minecraft.world.entity.item.PrimedTnt;
import net.minecraft.network.chat.Component;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Native TNT data and name-tag submission, retaining another renderer's existing label. */
@Mixin(TntRenderer.class)
public abstract class TntCountdownMixin {
 @Inject(method="extractRenderState(Lnet/minecraft/world/entity/item/PrimedTnt;Lnet/minecraft/client/renderer/entity/state/TntRenderState;F)V",at=@At("RETURN"))
 private void raichi$fuse(PrimedTnt entity,TntRenderState state,float partial,CallbackInfo ci){
  var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
  if(!RaichiClient.effectiveEnabled("tnt_countdown")||mc.player==null||mc.options.hideGui||state.distanceToCameraSq>c.tntLabelDistance*c.tntLabelDistance)return;
  float seconds=Math.max(0,entity.getFuse()-partial)/20f;
  int color=seconds<=c.tntWarningSeconds?c.tntWarningArgb:c.tntLabelArgb;
  var timer=Component.literal(String.format(java.util.Locale.ROOT,"%.1f s",seconds)).withStyle(s->s.withColor(color).withBold(true));
  state.nameTag=state.nameTag==null?timer:state.nameTag.copy().append(" · ").append(timer);
  if(state.nameTagAttachment==null)state.nameTagAttachment=new Vec3(0,state.boundingBoxHeight+.35,0);
 }
}
