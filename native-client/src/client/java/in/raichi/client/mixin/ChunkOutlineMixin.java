package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.ShapeRenderer;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.state.LevelRenderState;
import net.minecraft.world.phys.shapes.Shapes;
import com.mojang.blaze3d.vertex.PoseStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
/** Twelve depth-tested edges, plus optional local section bands. No chunk/world reads. */
@Mixin(LevelRenderer.class)
public abstract class ChunkOutlineMixin {
 @Inject(method="renderBlockOutline",at=@At("RETURN"))
 private void raichi$chunk(MultiBufferSource.BufferSource buffers,PoseStack poses,boolean translucent,LevelRenderState state,CallbackInfo ci){
  var mc=Minecraft.getInstance();if(translucent||mc.level==null||mc.options.hideGui||!RaichiClient.effectiveEnabled("chunk_borders"))return;
  var c=RaichiClient.CONFIG;var camera=state.cameraRenderState.pos;int x=Math.floorDiv((int)Math.floor(camera.x),16)*16,z=Math.floorDiv((int)Math.floor(camera.z),16)*16;
  int bottom=mc.level.getMinY(),top=mc.level.getMaxY();int color=((int)(c.chunkBorderOpacity*255)<<24)|(c.chunkBorderArgb&0xFFFFFF);
  var consumer=buffers.getBuffer(RenderTypes.lines());
  int radius=c.hudEffectsPerformanceMode?0:c.chunkGridRadius;
  for(int gx=-radius;gx<=radius;gx++)for(int gz=-radius;gz<=radius;gz++){
  ShapeRenderer.renderShape(poses,consumer,Shapes.box(0,bottom,0,16,top,16),x+gx*16-camera.x,-camera.y,z+gz*16-camera.z,color,(float)c.chunkBorderWidth);
if(c.chunkSectionBands){int center=Math.floorDiv((int)Math.floor(camera.y),16)*16;int low=c.chunkAllSections?Math.floorDiv(bottom,16)*16:Math.max(bottom,center-c.chunkBandRange*16);int high=c.chunkAllSections?top:Math.min(top,center+c.chunkBandRange*16);if(c.hudEffectsPerformanceMode){low=Math.max(bottom,center-16);high=Math.min(top,center+16);}for(int band=low;band<=high&&band<=low+2048;band+=16)ShapeRenderer.renderShape(poses,consumer,Shapes.box(0,band,0,16,band+.002,16),x+gx*16-camera.x,-camera.y,z+gz*16-camera.z,color,(float)c.chunkBorderWidth);}
  }
  buffers.endLastBatch();
 }
}
