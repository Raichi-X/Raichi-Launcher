/** Translate the premium renderer to the direct renderer present before 1.21.9. */
import path from 'node:path';
import {promises as fs} from 'node:fs';
import assert from 'node:assert/strict';

export function adaptRender(source,name){
  let s=source;
  if(name==='BlockOutlineAppearanceMixin.java')s=s.replace('DDDLnet/minecraft/client/renderer/state/BlockOutlineRenderState;I)V"), index=6','Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V"), index=8');
  if(name==='HurtColorMixin.java'||name==='MobSizeMixin.java')s=s.replaceAll('method="submit"','method="render(Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V"');
  if(name==='ItemPhysicsMixin.java')s=s.replaceAll('submit(Lnet/minecraft/client/renderer/entity/state/ItemEntityRenderState;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/SubmitNodeCollector;Lnet/minecraft/client/renderer/state/CameraRenderState;)V','render(Lnet/minecraft/client/renderer/entity/state/ItemEntityRenderState;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V');
  if(name==='NametagStorageMixin.java')s=s.replace('net.minecraft.client.renderer.feature.NameTagFeatureRenderer$Storage','net.minecraft.client.renderer.entity.EntityRenderer').replaceAll('method="add"','method="renderNameTag"');
  if(name==='SelectionOverlayMixin.java'||name==='VisibleItemMarkerMixin.java')s=s.replace('double z,boolean renderedLate,CallbackInfo ci','double z,CallbackInfo ci').replace('if(renderedLate)return;','').replace('if(!renderedLate)VisibleItems.emit','VisibleItems.emit');
  if(name==='BlockOutlineFillMixin.java'||name==='ChunkOutlineMixin.java'){
    s=s.replace('import net.minecraft.client.renderer.state.LevelRenderState;','import net.minecraft.client.Camera;')
      .replace('MultiBufferSource.BufferSource buffers,PoseStack poses,boolean translucent,LevelRenderState state','Camera view,MultiBufferSource.BufferSource buffers,PoseStack poses,boolean translucent');
    if(name==='BlockOutlineFillMixin.java')s=s.replace('var selected=state.blockOutlineRenderState;if(selected==null||selected.isTranslucent()!=translucent)return;var pos=selected.pos();var shape=selected.shape();var camera=state.cameraRenderState.pos;',
      'if(!(mc.hitResult instanceof net.minecraft.world.phys.BlockHitResult hit)||hit.getType()==net.minecraft.world.phys.HitResult.Type.MISS)return;var pos=hit.getBlockPos();var block=mc.level.getBlockState(pos);if(block.isAir()||!mc.level.getWorldBorder().isWithinBounds(pos)||net.minecraft.client.renderer.ItemBlockRenderTypes.getChunkRenderType(block).sortOnUpload()!=translucent)return;var shape=block.getShape(mc.level,pos,net.minecraft.world.phys.shapes.CollisionContext.of(view.getEntity()));var camera=view.getPosition();');
    else s=s.replace('state.cameraRenderState.pos','view.getPosition()');
  }
  if(name==='LegacyHitboxRendererMixin.java'){
    s=s.replace('import net.minecraft.client.renderer.SubmitNodeCollection;','import net.minecraft.client.renderer.entity.state.EntityRenderState;')
      .replace('net.minecraft.client.renderer.feature.HitboxFeatureRenderer','net.minecraft.client.renderer.entity.EntityRenderDispatcher')
      .replace('@Mixin(HitboxFeatureRenderer.class)','@Mixin(EntityRenderDispatcher.class)')
      .replace('    @Inject(method="render",at=@At("HEAD"))','    @org.spongepowered.asm.mixin.Unique private boolean raichi$styled;\n    @Inject(method="renderHitboxes",at=@At("HEAD"))')
      .replace('private void raichi$drawStyledBoxes(SubmitNodeCollection submits,MultiBufferSource.BufferSource buffers,CallbackInfo ci){\n        for(var submit:submits.getHitboxSubmits()){\n            var state=submit.hitboxesRenderState();','private void raichi$drawStyledBoxes(PoseStack poses,EntityRenderState entityState,HitboxesRenderState state,MultiBufferSource source,CallbackInfo ci){\n            raichi$styled=false;if(state==null||!(source instanceof MultiBufferSource.BufferSource buffers))return;')
      .replace('if(style==null||!style.visible())continue;\n            var poses=new PoseStack();poses.mulPose(submit.pose());','if(style==null)return;raichi$styled=true;if(!style.visible())return;')
      .replace('submit.entityRenderState().eyeHeight','entityState.eyeHeight')
      .replace('        }\n    }\n    @WrapOperation(method="render",','    }\n    @WrapOperation(method="renderHitboxes",')
      .replace('net/minecraft/client/renderer/feature/HitboxFeatureRenderer;','net/minecraft/client/renderer/entity/EntityRenderDispatcher;')
      .replace('if(((LegacyHitboxStyleAccess)(Object)state).raichi$legacyHitboxStyle()==null)original.call','if(!raichi$styled)original.call');
  }
  if(name==='NametagShadowMixin.java')s=s.replace('net.minecraft.client.renderer.feature.NameTagFeatureRenderer','net.minecraft.client.renderer.entity.EntityRenderer').replace('@Mixin(NameTagFeatureRenderer.class)','@Mixin(EntityRenderer.class)').replace('method="render"','method="renderNameTag"');
  if(name==='NativeNametagMixin.java')s=s.replace('import net.minecraft.client.renderer.state.CameraRenderState;','import net.minecraft.network.chat.Component;').replace('net.minecraft.client.renderer.SubmitNodeCollector','net.minecraft.client.renderer.MultiBufferSource').replace('method="submitNameTag"','method="renderNameTag"')
    .replace('EntityRenderState state,PoseStack pose,SubmitNodeCollector collector,CameraRenderState camera,Operation<Void> original','EntityRenderState state,Component label,PoseStack pose,MultiBufferSource buffers,int light,Operation<Void> original').replace('original.call(state,pose,collector,camera)','original.call(state,label,pose,buffers,light)');
  if(name==='ShieldAppearanceMixin.java')s=s.replaceAll('SubmitNodeCollector','MultiBufferSource');
  if(name==='TotemPresentationMixin.java')s=s.replace('float delta,net.minecraft.client.renderer.SubmitNodeCollector collector, CallbackInfo ci','float delta, CallbackInfo ci');
  if(name==='SkyAppearanceMixin.java')s=`package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.DaylightCurve;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.LevelRenderer;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Restrict the virtual time to the original sky render pass; world time is untouched. */
@Mixin(LevelRenderer.class)
public abstract class SkyAppearanceMixin {
    private static boolean raichi$override(ClientLevel level){return level.dimensionType().hasSkyLight()&&RaichiClient.effectiveEnabled("world_visuals")&&RaichiClient.CONFIG.worldTimeOverride;}
    private static float raichi$angle(){return (float)DaylightCurve.angle(RaichiClient.CONFIG.worldVisualTime);}
    @WrapOperation(method="method_62215",at=@At(value="INVOKE",target="Lnet/minecraft/client/multiplayer/ClientLevel;getTimeOfDay(F)F"))
    private float raichi$day(ClientLevel level,float partial,Operation<Float> original){return raichi$override(level)?raichi$angle():original.call(level,partial);}
    @WrapOperation(method="method_62215",at=@At(value="INVOKE",target="Lnet/minecraft/client/multiplayer/ClientLevel;getSunAngle(F)F"))
    private float raichi$sun(ClientLevel level,float partial,Operation<Float> original){return raichi$override(level)?raichi$angle()*(float)(Math.PI*2):original.call(level,partial);}
    @WrapOperation(method="method_62215",at=@At(value="INVOKE",target="Lnet/minecraft/client/multiplayer/ClientLevel;getStarBrightness(F)F"))
    private float raichi$stars(ClientLevel level,float partial,Operation<Float> original){if(!raichi$override(level))return original.call(level,partial);float stars=Math.clamp(1-((float)Math.cos(raichi$angle()*Math.PI*2)*2+.25f),0,1);return stars*stars*.5f;}
}
`;
  if(name==='CompactDebugMetrics.java'){
    s=s.replace('import net.minecraft.client.gui.components.debug.DebugEntryMemory;\n','').replace('import net.minecraft.client.gui.components.debug.DebugScreenDisplayer;\n','')
      .replace('private static final DebugEntryMemory MEMORY=new DebugEntryMemory();','private static long previousHeap, previousGc;')
      .replace(/    static List<String> allocation\(Minecraft mc\)\{[\s\S]*?\n    \}\n    private static final class Collector[\s\S]*?\n    \}\n/,`    static List<String> allocation(Minecraft mc){
        long now=System.nanoTime()/1_000_000;if(allocationSampled&&now-allocationAt<1000)return allocation;
        long heap=Runtime.getRuntime().totalMemory()-Runtime.getRuntime().freeMemory();
        long gc=java.lang.management.ManagementFactory.getGarbageCollectorMXBeans().stream().mapToLong(bean->Math.max(0,bean.getCollectionCount())).sum();
        if(allocationSampled&&gc==previousGc&&heap>=previousHeap&&now>allocationAt){long bytes=(heap-previousHeap)*1000/(now-allocationAt);allocation=List.of("Java heap growth estimate · "+bytes/1048576+" MB/s");}
        else allocation=List.of("Java heap growth estimate · collecting samples");
        previousHeap=heap;previousGc=gc;allocationAt=now;allocationSampled=true;return allocation;
    }
`);
  }
  return s;
}

export async function adaptPremiumRenderTree(project){
  const root=path.join(project,'src/client/java/in/raichi/client'),changed=[];
  async function visit(folder){for(const row of await fs.readdir(folder,{withFileTypes:true})){
    const file=path.join(folder,row.name);if(row.isDirectory())await visit(file);
    else if(row.isFile()&&row.name.endsWith('.java')){const original=await fs.readFile(file,'utf8'),next=adaptRender(original,row.name);if(next!==original){await fs.writeFile(file,next);changed.push(path.relative(root,file));}}
  }}
  await visit(root);assert.equal(changed.length,16,'Renderer bridge must retain all sixteen source adapters.');return changed;
}
