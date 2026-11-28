package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.training.*;
import in.raichi.client.ui.StudioHubScreen;
import in.raichi.client.ui.StudioSectionScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.CameraType;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.monster.zombie.Zombie;
import net.minecraft.network.protocol.game.ClientboundDamageEventPacket;
import java.nio.file.Files;
import java.util.*;
import java.util.function.BiConsumer;

/** Real native pages/input/rendering with a disposable local damage-handler fixture. */
final class TrainingCapture {
    private int stage,ticks;private boolean saved,jump,swimming,flying;private CameraType camera;private String clipboard;
    private final Map<String,Boolean> enabled=new HashMap<>();
    private boolean mobs,gliding,riding,swim;private String target;private int window;private double duration;
    private Zombie attacker;
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>400)throw new AssertionError("Training phase timeout "+stage);var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{
                check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.hasSingleplayerServer()&&mc.player!=null,"Training fixture runs only in the marked generated world");
                for(String id:List.of("movement_training","jump_timing","training_stats","ground_trace","auto_perspective"))enabled.put(id,c.enabled(id));
                jump=mc.options.keyJump.isDown();camera=mc.options.getCameraType();swimming=mc.player.isSwimming();flying=mc.player.getAbilities().flying;clipboard=mc.keyboardHandler.getClipboard();mobs=c.trainingIncludeMobs;window=c.trainingWindowTicks;duration=c.trainingFeedbackSeconds;target=c.autoPerspectiveTarget;gliding=c.autoPerspectiveGliding;riding=c.autoPerspectiveRiding;swim=c.autoPerspectiveSwimming;saved=true;
                check.accept(!c.enabled("movement_training")&&!c.enabled("auto_perspective"),"New training and automatic camera features default off");
                mc.setScreen(new StudioHubScreen(null,"Gameplay"));stage=1;ticks=0;
            }
            case 1->{if(ticks<22)return false;NativeUiActions.press(mc,"Practice and feedback");stage=2;ticks=0;}
            case 2->{if(ticks<22)return false;NativeUiActions.press(mc,"Movement training");stage=3;ticks=0;}
            case 3->{
                if(ticks<22)return false;
                check.accept(mc.screen instanceof StudioSectionScreen&&NativeUiActions.hasButton(mc,"Settings")&&NativeUiActions.hasButton(mc,"Session")&&NativeUiActions.hasButton(mc,"History"),"Gameplay hub opens three distinct native training tabs");
                NativeUiActions.press(mc,"Movement training");check.accept(c.enabled("movement_training"),"Training master responds to real native pointer input");
                capture.accept("training-settings.png",()->{NativeUiActions.press(mc,"Session");stage=4;ticks=0;});
            }
            case 4->{
                if(ticks<22)return false;NativeUiActions.press(mc,"Start / resume training");
                check.accept(MovementTraining.model().running(),"Native Start starts a manual observed session");
                NativeUiActions.press(mc,"Copy session stats");check.accept(mc.keyboardHandler.getClipboard().contains("observed client ticks"),"Session copy carries explicit observation semantics");
                capture.accept("training-session.png",()->{
                    c.modules.put("jump_timing",true);c.modules.put("training_stats",true);c.modules.put("ground_trace",true);c.trainingIncludeMobs=true;c.trainingWindowTicks=20;c.trainingFeedbackSeconds=5;mc.setScreen(null);mc.options.keyJump.setDown(false);mc.player.getAbilities().flying=false;mc.player.onUpdateAbilities();MovementTraining.model().clear();
                    attacker=new Zombie(EntityType.ZOMBIE,mc.level);attacker.setNoAi(true);attacker.setPos(mc.player.getX()+3,mc.player.getY(),mc.player.getZ());mc.level.addEntity(attacker);stage=5;ticks=0;
                });
            }
            case 5->{if(ticks<4)return false;mc.options.keyJump.setDown(true);stage=6;ticks=0;}
            case 6->{
                if(ticks<2)return false;
                mc.getConnection().handleDamageEvent(new ClientboundDamageEventPacket(mc.player,mc.level.damageSources().mobAttack(attacker)));
                check.accept(MovementTraining.model().stats().hits()==1&&MovementTraining.model().stats().early()==1,"Actual original damage handler pairs a prior observed jump edge once · "+MovementTraining.model().stats()+" · flying="+mc.player.getAbilities().flying);
                check.accept(MovementTraining.model().trace().size()>0,"Real player ticks populate the bounded ground trace");
                check.accept(MovementTraining.model().trace().stream().anyMatch(p->Double.isFinite(p.height())),"Generated-world loaded collision shapes provide real finite ground heights");
                mc.options.keyJump.setDown(false);stage=7;ticks=0;
            }
            case 7->{
                if(ticks<3)return false;
                mc.getConnection().handleDamageEvent(new ClientboundDamageEventPacket(mc.player,mc.level.damageSources().mobAttack(attacker)));
                stage=8;ticks=0;
            }
            case 8->{if(ticks<2)return false;mc.options.keyJump.setDown(true);stage=9;ticks=0;}
            case 9->{
                if(ticks<2)return false;check.accept(MovementTraining.model().stats().late()==1&&MovementTraining.model().stats().paired()==2,"A later real jump edge matches the pending observed hit");
                capture.accept("training-live-hud.png",()->{mc.options.keyJump.setDown(false);mc.setScreen(new StudioSectionScreen(null,"Training"));stage=10;ticks=0;});
            }
            case 10->{if(ticks<22)return false;NativeUiActions.press(mc,"History");stage=11;ticks=0;}
            case 11->{
                if(ticks<22)return false;check.accept(MovementTraining.model().history().size()==2,"Native history retains exactly the two own observed matches");
                capture.accept("training-history.png",()->{NativeUiActions.press(mc,"Session");stage=12;ticks=0;});
            }
            case 12->{
                if(ticks<22)return false;NativeUiActions.press(mc,"Reset this session…");
                check.accept(mc.screen instanceof net.minecraft.client.gui.screens.ConfirmScreen,"Session reset needs an explicit native confirmation");NativeUiActions.press(mc,"Cancel");
                check.accept(MovementTraining.model().history().size()==2,"Cancelling session reset preserves observed history");
                mc.setScreen(new StudioSectionScreen(null,"AutoPerspective"));stage=13;ticks=0;
            }
            case 13->{
                if(ticks<22)return false;NativeUiActions.press(mc,"Automatic perspective");check.accept(c.enabled("auto_perspective"),"Automatic camera is separately opt-in through the native page");
                capture.accept("training-auto-perspective.png",()->{mc.setScreen(null);stage=14;ticks=0;});
            }
            case 14->{
                c.autoPerspectiveSwimming=true;c.autoPerspectiveGliding=c.autoPerspectiveRiding=false;c.autoPerspectiveTarget="THIRD_PERSON_BACK";mc.options.setCameraType(CameraType.FIRST_PERSON);mc.player.setSwimming(true);AutoPerspective.tick(mc);
                check.accept(mc.options.getCameraType()==CameraType.THIRD_PERSON_BACK,"Actual local swimming state activates the selected native camera option");
                mc.options.setCameraType(CameraType.THIRD_PERSON_FRONT);AutoPerspective.tick(mc);
                check.accept(mc.options.getCameraType()==CameraType.THIRD_PERSON_FRONT,"Manual native perspective change wins while the activity continues");
                mc.player.setSwimming(false);AutoPerspective.tick(mc);check.accept(mc.options.getCameraType()==CameraType.THIRD_PERSON_FRONT,"Ending the activity does not overwrite the player's later camera choice");
                mc.player.setSwimming(true);AutoPerspective.tick(mc);mc.player.setSwimming(false);AutoPerspective.tick(mc);
                check.accept(mc.options.getCameraType()==CameraType.THIRD_PERSON_FRONT,"A fresh activity restores its exact captured original perspective");
                restore(mc);Files.writeString(mc.gameDirectory.toPath().resolve("training-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual native hub, tabs, pointer input, Start/copy/cancel, real jump-key tick observations and original client damage handler with generated local attacker; loaded collision height and live HUD captures; native camera selection with an explicit disposable swimming-state fixture. Not a real remote server timing or damage attribution certificate.\"}");return true;
            }
            default->throw new AssertionError("Unknown training phase");
        }return false;
    }
    void restore(Minecraft mc){if(!saved)return;saved=false;var c=RaichiClient.CONFIG;
        MovementTraining.model().pause();MovementTraining.model().clear();enabled.forEach(c.modules::put);c.trainingIncludeMobs=mobs;c.trainingWindowTicks=window;c.trainingFeedbackSeconds=duration;c.autoPerspectiveTarget=target;c.autoPerspectiveGliding=gliding;c.autoPerspectiveRiding=riding;c.autoPerspectiveSwimming=swim;
        if(attacker!=null){attacker.discard();attacker=null;}if(mc.player!=null){mc.player.setSwimming(swimming);mc.player.getAbilities().flying=flying;mc.player.onUpdateAbilities();}AutoPerspective.tick(mc);mc.options.setCameraType(camera);mc.options.keyJump.setDown(jump);mc.keyboardHandler.setClipboard(clipboard);c.save();
    }
}
