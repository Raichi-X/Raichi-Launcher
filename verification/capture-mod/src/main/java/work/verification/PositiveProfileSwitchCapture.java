package work.verification;

import com.google.gson.*;
import in.raichi.client.launcher.ProfileSwitchBridge;
import in.raichi.client.ui.LauncherProfilesScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.ConfirmScreen;
import java.nio.file.*;
import java.util.UUID;
import java.util.function.BiConsumer;

/** Dedicated positive save/restart run. Never active in an ordinary verification or shipped client. */
final class PositiveProfileSwitchCapture {
    private final DisposableWorldCapture world=new DisposableWorldCapture();
    private int stage,ticks;private long started;private volatile boolean proofAdded;private volatile Throwable proofError;
    private final String proof="RaichiHandoffProof-"+UUID.randomUUID();private String target;
    static boolean enabled(){return Boolean.getBoolean("raichi.profileHandoffVerification");}
    String folderName(){return world.folderName();}
    private void next(int value){stage=value;ticks=0;}
    void tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(started==0)started=System.nanoTime();if(System.nanoTime()-started>360_000_000_000L)throw new AssertionError("Positive profile handoff timed out at "+stage);ticks++;
        Path game=mc.gameDirectory.toPath();if(!Files.isRegularFile(game.resolve("RAICHI_DISPOSABLE_VERIFICATION")))throw new AssertionError("Unmarked game refused");
        switch(stage){
            case 0->{var process=new JsonObject();process.addProperty("pid",ProcessHandle.current().pid());process.addProperty("context",System.getProperty("raichi.launcherBridge",""));process.addProperty("created",System.currentTimeMillis());Files.writeString(game.resolve("profile-switch-native-process.json"),process.toString());check.accept(!process.get("context").getAsString().isBlank(),"Positive handoff has an explicit owned launcher context");next(1);}
            case 1->{if(!(mc.screen instanceof TitleScreen)||ticks<40)return;world.start(mc);next(2);}
            case 2->{if(!world.ready(mc))return;check.accept(mc.getSingleplayerServer()!=null&&mc.player!=null,"Positive handoff starts inside a generated single-player world");var server=mc.getSingleplayerServer();server.execute(()->{try{var player=server.getPlayerList().getPlayer(mc.player.getUUID());if(player==null)throw new IllegalStateException("Generated server player unavailable");player.addTag(proof);proofAdded=player.getTags().contains(proof);}catch(Throwable error){proofError=error;}});next(3);}
            case 3->{if(proofError!=null)throw new AssertionError(proofError);if(!proofAdded||!ProfileSwitchBridge.view().available())return;var entry=ProfileSwitchBridge.view().profiles().stream().filter(p->!p.id().equals(ProfileSwitchBridge.view().current())).findFirst().orElseThrow();target=entry.id();check.accept(entry.version().equals("1.6.4"),"Owned target is an actual different Minecraft version");mc.setScreen(new LauncherProfilesScreen(null));next(4);}
            case 4->{if(ticks<20)return;var button=targetButton(mc);NativeUiActions.click(mc,button);next(5);}
            case 5->{if(ticks<10)return;check.accept(mc.screen instanceof ConfirmScreen,"Native launcher profile selection opens a real save-and-switch confirmation");NativeUiActions.press(mc,"Stay here");next(6);}
            case 6->{if(ticks<15)return;check.accept(mc.player!=null&&mc.hasSingleplayerServer()&&!ProfileSwitchBridge.busy(),"Canceling the native confirmation keeps the current world open");capture.accept("handoff-profile-library.png",()->{NativeUiActions.click(mc,targetButton(mc));next(7);});}
            case 7->{if(ticks<10)return;check.accept(mc.screen instanceof ConfirmScreen,"The native switch can be requested again after cancellation");var result=new JsonObject();result.addProperty("status","REQUESTED_SAVE_AND_SWITCH");result.addProperty("pid",ProcessHandle.current().pid());result.addProperty("target",target);result.addProperty("world",world.folderName());result.addProperty("player",mc.player.getUUID().toString());result.addProperty("proof",proof);result.addProperty("created",System.currentTimeMillis());Files.writeString(game.resolve("profile-switch-native-requested.json"),result.toString());capture.accept("handoff-save-confirmation.png",()->{NativeUiActions.press(mc,"Save & switch");next(8);});}
            case 8->{if(ProfileSwitchBridge.status().startsWith("The switch")||ProfileSwitchBridge.status().contains("canceled"))throw new AssertionError("Positive native switch failed: "+ProfileSwitchBridge.status());}
        }
    }
    private Button targetButton(Minecraft mc){var entry=ProfileSwitchBridge.view().profiles().stream().filter(row->row.id().equals(target)).findFirst().orElseThrow();return mc.screen.children().stream().filter(row->row instanceof Button).map(row->(Button)row).filter(row->row.active&&row.visible&&row.getMessage().getString().startsWith(entry.name()+" · ")).findFirst().orElseThrow(()->new AssertionError("Owned target row unavailable"));}
}
