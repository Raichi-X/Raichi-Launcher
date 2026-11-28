package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.visual.VisibleItems;
import in.raichi.client.ui.StudioHubScreen;
import in.raichi.client.ui.StudioSectionScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.ItemEntityRenderer;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.core.BlockPos;
import net.minecraft.world.phys.Vec3;
import java.nio.file.Files;
import java.util.*;
import java.util.function.BiConsumer;

/** Native item renderer and actual depth-tested marker screenshots, disposable world only. */
final class VisibleItemsCapture {
    private int stage,ticks;private boolean saved,age,markers,estimate,names,crouch,rare,overlay,reduced;
    private String shape,minimum;private double distance,opacity;private float yaw,pitch;
    private ItemEntity item;private BlockPos obstacle;private net.minecraft.world.level.block.state.BlockState oldBlock;
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>400)throw new AssertionError("Visible item phase timeout "+stage+" rendered="+VisibleItems.emittedLastFrame());var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{
                check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.hasSingleplayerServer()&&mc.player!=null,"Item visual fixture is restricted to the marked generated world");
                age=c.enabled("item_age");markers=c.enabled("loot_markers");estimate=c.itemAgeEstimate;names=c.lootShowName;crouch=c.itemAgeCrouch;rare=c.lootRarity;shape=c.lootShape;minimum=c.lootMinimumRarity;distance=c.lootDistance;opacity=c.lootOpacity;overlay=mc.debugEntries.isOverlayVisible();reduced=c.reducedMotion;yaw=mc.player.getYRot();pitch=mc.player.getXRot();saved=true;
                check.accept(!age&&!markers,"Native item-age and marker modules begin off");mc.setScreen(new StudioHubScreen(null,"Visuals"));stage=1;ticks=0;
            }
            case 1->{if(ticks<22)return false;NativeUiActions.press(mc,"Items and motion");stage=2;ticks=0;}
            case 2->{if(ticks<22)return false;NativeUiActions.press(mc,"Visible loot");stage=3;ticks=0;}
            case 3->{
                if(ticks<22)return false;check.accept(mc.screen instanceof StudioSectionScreen&&NativeUiActions.hasButton(mc,"Labels")&&NativeUiActions.hasButton(mc,"Markers")&&NativeUiActions.hasButton(mc,"Range and warning"),"Visible loot opens three focused native pages");
                NativeUiActions.press(mc,"Observed item age labels");check.accept(c.enabled("item_age"),"Native pointer enables observed age independently");
                check.accept(!c.itemAgeEstimate,"Configured expiry estimate defaults off");
                capture.accept("items-label-settings.png",()->{NativeUiActions.press(mc,"Markers");stage=4;ticks=0;});
            }
            case 4->{
                if(ticks<22)return false;NativeUiActions.press(mc,"Visible loot markers");check.accept(c.enabled("loot_markers"),"Native pointer independently enables loot markers");
                capture.accept("items-marker-settings.png",()->{
                    mc.setScreen(null);mc.debugEntries.setOverlayVisible(false);c.itemAgeCrouch=false;c.lootShowName=false;c.itemAgeEstimate=true;c.lootMinimumRarity="ALL";c.lootShape="SOLID";c.lootOpacity=.85;c.lootDistance=32;c.reducedMotion=true;
                    mc.player.setYRot(0);mc.player.setXRot(0);var pos=mc.player.getEyePosition().add(0,-.25,4);
                    item=new ItemEntity(mc.level,pos.x,pos.y,pos.z,new ItemStack(Items.DIAMOND,3));item.setNoGravity(true);item.setDeltaMovement(Vec3.ZERO);mc.level.addEntity(item);stage=5;ticks=0;
                });
            }
            case 5->{
                if(ticks<25)return false;var state=state(mc);
                check.accept(state.nameTag!=null&&state.nameTag.getString().contains("Seen ")&&state.nameTag.getString().contains("estimate "),"Actual native renderer adds source-labelled seen age and an explicit estimate");
                check.accept(!state.item.isEmpty(),"Native model resolver retains the original diamond ItemStack model");
                if(VisibleItems.emittedLastFrame()==0)return false;
                check.accept(VisibleItems.emittedLastFrame()>0&&VisibleItems.emittedLastFrame()<=64,"Actual native gizmo emission creates a bounded visible item marker");
                capture.accept("items-live-loot-markers.png",()->{
                    var midpoint=mc.gameRenderer.getMainCamera().position().lerp(item.getBoundingBox().getCenter(),.5);obstacle=BlockPos.containing(midpoint);oldBlock=mc.level.getBlockState(obstacle);mc.level.setBlock(obstacle,Blocks.STONE.defaultBlockState(),3);stage=6;ticks=0;
                });
            }
            case 6->{
                if(ticks<12)return false;check.accept(state(mc).nameTag==null,"A real opaque intervening block prevents an added item label");check.accept(VisibleItems.emittedLastFrame()==0,"A real opaque intervening block prevents marker emission");
                capture.accept("items-occluded.png",()->{mc.level.setBlock(obstacle,oldBlock,3);obstacle=null;c.modules.put("item_age",false);c.modules.put("loot_markers",false);stage=7;ticks=0;});
            }
            case 7->{
                if(ticks<12)return false;check.accept(state(mc).nameTag==null&&!state(mc).item.isEmpty()&&VisibleItems.emittedLastFrame()==0,"Disabled modules preserve native item models without client labels or markers");
                restore(mc);Files.writeString(mc.gameDirectory.toPath().resolve("visible-items-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual native hub/settings pointer callbacks, original item extraction/model, labelled observed age and optional estimate, actual bounded gizmo emission, intervening block occlusion and disabled fallback in generated world. No exact remote spawn-age/server-expiry or performance claim.\"}");return true;
            }
            default->throw new AssertionError("Unknown visible item phase");
        }return false;
    }
    private net.minecraft.client.renderer.entity.state.ItemEntityRenderState state(Minecraft mc){var renderer=(ItemEntityRenderer)(Object)mc.getEntityRenderDispatcher().getRenderer(item);var state=renderer.createRenderState();renderer.extractRenderState(item,state,0);return state;}
    void restore(Minecraft mc){if(!saved)return;saved=false;var c=RaichiClient.CONFIG;c.modules.put("item_age",age);c.modules.put("loot_markers",markers);c.itemAgeEstimate=estimate;c.lootShowName=names;c.itemAgeCrouch=crouch;c.lootRarity=rare;c.lootShape=shape;c.lootMinimumRarity=minimum;c.lootDistance=distance;c.lootOpacity=opacity;c.reducedMotion=reduced;mc.debugEntries.setOverlayVisible(overlay);
        if(obstacle!=null&&mc.level!=null&&mc.level.getBlockState(obstacle).is(Blocks.STONE))mc.level.setBlock(obstacle,oldBlock,3);obstacle=null;if(item!=null){item.discard();item=null;}if(mc.player!=null){mc.player.setYRot(yaw);mc.player.setXRot(pitch);}c.save();
    }
}
