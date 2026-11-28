package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.state.LevelRenderState;
import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Add original target faces after native edges, without replacing selection or mod renderers. */
@Mixin(LevelRenderer.class)
public abstract class BlockOutlineFillMixin {
 @Inject(method="renderBlockOutline",at=@At("RETURN"))
 private void raichi$faces(MultiBufferSource.BufferSource buffers,PoseStack poses,boolean translucent,LevelRenderState state,CallbackInfo ci){
  var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
  if(mc.level==null||mc.options.hideGui||!c.blockOutlineFill||c.blockFillOpacity<=0||!RaichiClient.effectiveEnabled("block_outline"))return;
  var selected=state.blockOutlineRenderState;if(selected==null||selected.isTranslucent()!=translucent)return;var pos=selected.pos();var shape=selected.shape();var camera=state.cameraRenderState.pos;
  int color=((int)(c.blockFillOpacity*255)<<24)|(c.blockFillArgb&0xFFFFFF);
  var out=buffers.getBuffer(RenderTypes.debugQuads());in.raichi.client.visual.OutlineFaces.draw(poses.last(),out,shape,pos.getX()-camera.x,pos.getY()-camera.y,pos.getZ()-camera.z,color);buffers.endLastBatch();
 }
}
