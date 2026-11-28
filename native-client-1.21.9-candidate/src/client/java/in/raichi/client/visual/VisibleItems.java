package in.raichi.client.visual;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.state.ItemEntityRenderState;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.network.chat.Component;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.level.ClipContext;
import java.lang.ref.WeakReference;
import java.util.WeakHashMap;

/** Only native-rendered, loaded visible items. Original item models are never replaced. */
public final class VisibleItems {
    private static final WeakHashMap<ItemEntity,Track> TRACKS=new WeakHashMap<>();
    private static WeakReference<Object> world=new WeakReference<>(null);
    private static long queryWindow;private static int queries,lastEmitted;
    private static final class Track {final VisibleItemPolicy policy=new VisibleItemPolicy();VisibleItemPolicy.Age age;long renderedAt;Vec3 position;int rarity;}
    private VisibleItems(){ }
    private static boolean enabled(){return RaichiClient.effectiveEnabled("item_age")||RaichiClient.effectiveEnabled("loot_markers");}
    private static boolean visible(Minecraft mc,ItemEntity entity){
        if(mc.player==null||mc.level==null||mc.options.hideGui||RaichiClient.CONFIG.cleanCapture||entity.isRemoved()||entity.isInvisible())return false;
        var camera=mc.gameRenderer.getMainCamera().position();var center=entity.getBoundingBox().getCenter();
        if(camera.distanceToSqr(center)>RaichiClient.CONFIG.lootDistance*RaichiClient.CONFIG.lootDistance)return false;
        // Never infer an unobstructed line through unloaded chunks. This loop is
        // bounded by the configured <=64-block range and tests only loaded state.
        int steps=Math.max(1,(int)Math.ceil(camera.distanceTo(center)/8));
        for(int i=0;i<=steps;i++){var point=camera.lerp(center,(double)i/steps);if(!mc.level.hasChunk(((int)Math.floor(point.x))>>4,((int)Math.floor(point.z))>>4))return false;}
        long window=System.nanoTime()/16_000_000L;if(queryWindow!=window){queryWindow=window;queries=0;}
        if(++queries>(RaichiClient.CONFIG.hudEffectsPerformanceMode?16:64))return false;
        var hit=mc.level.clip(new ClipContext(camera,center,ClipContext.Block.COLLIDER,ClipContext.Fluid.NONE,mc.player));
        return hit.getType()==HitResult.Type.MISS||camera.distanceToSqr(hit.getLocation())+.01>=camera.distanceToSqr(center);
    }
    public static void observe(ItemEntity entity,ItemEntityRenderState state,float partial){
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(world.get()!=mc.level){TRACKS.clear();world=new WeakReference<>(mc.level);}
        if(!enabled()){TRACKS.clear();return;}
        if(!visible(mc,entity)||!accepted(entity))return;
        var track=TRACKS.get(entity);if(track==null){if(TRACKS.size()>=256)TRACKS.remove(TRACKS.keySet().iterator().next());track=new Track();TRACKS.put(entity,track);}
        track.age=track.policy.observe(entity.tickCount,c.itemAgeAssumedSeconds);track.renderedAt=System.nanoTime();
        track.position=entity.getPosition(partial);Integer rarity=entity.getItem().getRarity().color().getColor();track.rarity=rarity==null?c.lootArgb:0xFF000000|rarity;
        boolean showAge=RaichiClient.presentationEnabled("item_age")&&(!c.itemAgeCrouch||mc.player.isCrouching());
        boolean showName=RaichiClient.presentationEnabled("loot_markers")&&c.lootShowName&&(!c.lootNameCrouch||mc.player.isCrouching());
        if(!showAge&&!showName)return;
        String age="Seen "+VisibleItemPolicy.duration(track.age.seenTicks());
        if(c.itemAgeEstimate)age+=" · estimate "+VisibleItemPolicy.duration(track.age.estimatedRemainingTicks());
        var label=Component.empty();
        if(showName)label.append(entity.getItem().getHoverName().copy().withColor(c.lootRarity?track.rarity:c.lootNameArgb));
        if(showName&&showAge)label.append(" · ");if(showAge)label.append(Component.literal(age).withColor(c.itemAgeArgb));
        // Respect a name supplied by a resource pack or another renderer.
        state.nameTag=state.nameTag==null?label:state.nameTag.copy().append(" · ").append(label);
        if(state.nameTagAttachment==null)state.nameTagAttachment=new Vec3(0,state.boundingBoxHeight+.35,0);
    }
    public static void emit(com.mojang.blaze3d.vertex.PoseStack poses,net.minecraft.client.renderer.MultiBufferSource.BufferSource buffers,Frustum frustum,double x,double y,double z){
        lastEmitted=0;
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(!RaichiClient.effectiveEnabled("loot_markers")||mc.player==null||mc.level==null||world.get()!=mc.level||mc.options.hideGui||c.cleanCapture)return;
        long now=System.nanoTime();int drawn=0,limit=c.hudEffectsPerformanceMode?16:64;var camera=new Vec3(x,y,z);
        for(var entry:TRACKS.entrySet()){
            if(drawn>=limit)break;var entity=entry.getKey();var t=entry.getValue();
            if(entity==null||t.position==null||t.age==null||now-t.renderedAt<0||now-t.renderedAt>250_000_000L||!accepted(entity)||!visible(mc,entity))continue;
            double opacity=c.lootOpacity*VisibleItemPolicy.fade(camera.distanceTo(t.position),c.lootDistance,c.lootFade?c.lootFadeStart:c.lootDistance);
            if(c.itemAgeFlash)opacity*=VisibleItemPolicy.pulse(t.age,c.itemAgeWarningSeconds,c.itemAgeFlashTicks,c.itemAgeDynamicFlash,c.itemAgeMinimumFlashTicks,c.reducedMotion);
            if(opacity<=.01)continue;
            double radius=c.lootRadius,base=t.position.y+c.lootOffsetY,height=c.lootHeight;
            var box=new AABB(t.position.x-radius,base,t.position.z-radius,t.position.x+radius,base+height,t.position.z+radius);
            if(!frustum.isVisible(box))continue;
            int color=(c.lootRarity?t.rarity:c.lootArgb)&0xFFFFFF|((int)Math.round(opacity*255)<<24);
            if(c.lootShape.equals("LINE"))LegacyWorldLines.line(poses,buffers,new Vec3(t.position.x,base,t.position.z),new Vec3(t.position.x,base+height,t.position.z),camera,color,c.lootLineWidth);
            else {
                int fill=c.lootShape.equals("SOLID")?(color&0xFFFFFF)|((int)Math.round(opacity*90)<<24):0;
                LegacyWorldLines.box(poses,buffers,box,camera,color,1,fill);
            }
            drawn++;lastEmitted=drawn;
        }
    }
    public static int tracked(){return TRACKS.size();}
    public static int emittedLastFrame(){return lastEmitted;}
    private static boolean accepted(ItemEntity entity){int minimum=switch(RaichiClient.CONFIG.lootMinimumRarity){case "UNCOMMON"->1;case "RARE"->2;case "EPIC"->3;default->0;};return entity.getItem().getRarity().ordinal()>=minimum;}
}
