package work.verification;
import in.raichi.client.RaichiClient;
import in.raichi.client.ui.StudioSectionScreen;
import in.raichi.client.visual.HurtColorPolicy;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.monster.zombie.Zombie;
import net.minecraft.world.phys.Vec3;
import java.nio.file.Files;
import java.util.function.BiConsumer;
/** Original collector submission is observed, never replaced by a test renderer. */
final class HurtColorCapture {
    private int stage,ticks;private boolean saved,enabled,creatures;private int color;private double strength;private float yaw,pitch;private Zombie creature;private long before;
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>400)throw new AssertionError("Hurt color phase timeout "+stage);var c=RaichiClient.CONFIG;
        if(creature!=null){creature.hurtTime=10;creature.setDeltaMovement(Vec3.ZERO);}
        switch(stage){
            case 0->{
                check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.hasSingleplayerServer(),"Hurt tint fixture uses only the marked generated world");
                enabled=c.enabled("hurt_color");creatures=c.hurtColorCreatures;color=c.hurtColorArgb;strength=c.hurtColorAmount;yaw=mc.player.getYRot();pitch=mc.player.getXRot();saved=true;
                mc.setScreen(new StudioSectionScreen(null,"HurtColor"));stage=1;ticks=0;
            }
            case 1->{
                if(ticks<22)return false;NativeUiActions.press(mc,"Custom hurt model tint");check.accept(c.enabled("hurt_color"),"Native pointer enables the separate hurt model tint");
                capture.accept("entity-hurt-tint-settings.png",()->{c.hurtColorCreatures=true;c.hurtColorArgb=0xFF72DCB6;c.hurtColorAmount=.8;mc.setScreen(null);mc.player.setYRot(0);mc.player.setXRot(0);var pos=mc.player.position().add(0,0,4);creature=new Zombie(EntityType.ZOMBIE,mc.level);creature.setNoAi(true);creature.setNoGravity(true);creature.setPos(pos.x,pos.y,pos.z);creature.hurtTime=10;mc.level.addEntity(creature);HurtColorObservation.x=pos.x;HurtColorObservation.z=pos.z;HurtColorObservation.watching=true;before=HurtColorObservation.calls;stage=2;ticks=0;});
            }
            case 2->{
                if(ticks<20||HurtColorObservation.calls<=before)return false;
                check.accept(HurtColorObservation.color==HurtColorPolicy.tint(0xFFFFFFFF,c.hurtColorArgb,c.hurtColorAmount),"Actual native base-model submission receives the composed selected hurt color");
                check.accept(HurtColorObservation.overlay==OverlayTexture.pack(0,false),"Only the base-model submission removes native red while keeping the original white-overlay coordinate");
                capture.accept("entity-hurt-custom.png",()->{c.modules.put("hurt_color",false);before=HurtColorObservation.calls;stage=3;ticks=0;});
            }
            case 3->{
                if(ticks<20||HurtColorObservation.calls<=before)return false;
                check.accept(HurtColorObservation.color==0xFFFFFFFF&&HurtColorObservation.overlay==OverlayTexture.pack(0,true),"Disabled hurt tint returns exact native model color and native red overlay");
                capture.accept("entity-hurt-native.png",()->{c.modules.put("hurt_color",true);c.hurtColorCreatures=false;before=HurtColorObservation.calls;stage=4;ticks=0;});
            }
            case 4->{
                if(ticks<20||HurtColorObservation.calls<=before)return false;
                check.accept(HurtColorObservation.color==0xFFFFFFFF&&HurtColorObservation.overlay==OverlayTexture.pack(0,true),"The creature filter preserves native feedback even while the feature is enabled");
                c.hurtColorCreatures=true;c.hurtColorAmount=0;before=HurtColorObservation.calls;stage=5;ticks=0;
            }
            case 5->{
                if(ticks<20||HurtColorObservation.calls<=before)return false;
                check.accept(HurtColorObservation.color==0xFFFFFFFF&&HurtColorObservation.overlay==OverlayTexture.pack(0,true),"Zero strength uses native feedback without suppressing its original overlay");
                restore(mc);Files.writeString(mc.gameDirectory.toPath().resolve("hurt-color-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual native settings pointer and original base-model collector arguments in a generated local hurt-state fixture; selected tint, overlay coordinate, disabled/filter/zero-strength native fallback. Armor and separate layers are not intercepted.\"}");return true;
            }
            default->throw new AssertionError("Unknown hurt tint phase");
        }return false;
    }
    void restore(Minecraft mc){if(!saved)return;saved=false;var c=RaichiClient.CONFIG;c.modules.put("hurt_color",enabled);c.hurtColorCreatures=creatures;c.hurtColorArgb=color;c.hurtColorAmount=strength;HurtColorObservation.watching=false;if(creature!=null){creature.discard();creature=null;}if(mc.player!=null){mc.player.setYRot(yaw);mc.player.setXRot(pitch);}c.save();}
}
