package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.config.ClientProfileSettings;
import in.raichi.client.hud.HudTextParts;
import in.raichi.client.network.*;
import in.raichi.client.ui.ModuleSettingsScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.server.IntegratedServer;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import com.mojang.blaze3d.platform.InputConstants;
import java.nio.file.*;
import java.util.concurrent.CompletableFuture;
import java.util.function.BiConsumer;

/** Actual integrated-server APIs and original packet handlers; never injects model observations. */
final class ServerTimingCapture {
    private record NativeState(float rate,boolean frozen,int steps,boolean sprint,boolean paused){ }
    private int stage,ticks,uiStep,assertions;
    private long phaseAt,sprintAt;
    private boolean captured,enabled,target,work,overlay,hideGui,sprintRequested;
    private ClientConfig.HudPlacement placement;
    private IntegratedServer owned;
    private NativeState original;
    private CompletableFuture<NativeState> initial,restored;
    private CompletableFuture<Void> emergencyStop;
    private CompletableFuture<?> action;
    private static Object field(String name)throws Exception{var field=ServerTickTelemetry.class.getDeclaredField(name);field.setAccessible(true);return field.get(null);}
    private static ServerTickTimingModel.Snapshot snapshot(String name)throws Exception{return ((ServerTickTimingModel)field(name)).snapshot(System.nanoTime());}
    private void next(int value){stage=value;ticks=0;phaseAt=System.nanoTime();}
    private void check(BiConsumer<Boolean,String> output,boolean value,String message){output.accept(value,message);assertions++;}
    private static NativeState nativeState(IntegratedServer server){var t=server.tickRateManager();return new NativeState(t.tickrate(),t.isFrozen(),t.frozenTicksToRun(),t.isSprinting(),server.isPaused());}
    private static boolean done(CompletableFuture<?> task){if(task==null||!task.isDone())return false;task.join();return true;}
    private static boolean live(ServerTickTimingModel.Snapshot value,double target){return value.phase()==ServerTickTimingModel.Phase.LIVE&&value.ticksPerSecond().isPresent()&&value.ticksPerSecond().getAsDouble()>0&&value.announcedTarget().isPresent()&&Math.abs(value.announcedTarget().getAsDouble()-target)<.01;}
    private static boolean readout(Minecraft mc,String text){var lines=ServerTickTelemetry.lines(mc);return !lines.isEmpty()&&lines.getFirst().contains(text);}
    private static boolean pressSetting(Minecraft mc,String label){
        var control=mc.screen.children().stream().filter(child->child instanceof AbstractWidget w&&w.getMessage().getString().equals(label)).map(child->(AbstractWidget)child).findFirst().orElseThrow(()->new AssertionError("Missing timing setting: "+label));
        if(!control.visible||control.getY()<160||control.getBottom()>mc.screen.height-20){NativeUiActions.scroll(mc,180,200,control.getY()<160?3:-3);return false;}
        NativeUiActions.press(mc,label);return true;
    }
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> output,BiConsumer<String,Runnable> capture)throws Exception{
        if(phaseAt==0)phaseAt=System.nanoTime();
        if(++ticks>900||System.nanoTime()-phaseAt>45_000_000_000L)throw new AssertionError("Server timing phase timed out: "+stage+" local="+snapshot("local")+" observed="+snapshot("observed"));
        var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{
                if(mc.screen!=null)mc.setScreen(null);if(ticks<25)return false;
                check(output,Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.getSingleplayerServer()!=null&&mc.getSingleplayerServer().getPlayerList().getPlayers().size()==1,"Server timing actions are restricted to the marked one-player generated world");
                enabled=c.enabled("tps");target=c.serverTimingShowTarget;work=c.serverTimingShowWork;overlay=mc.debugEntries.isOverlayVisible();hideGui=mc.options.hideGui;placement=c.placement("tps").copy();captured=true;owned=mc.getSingleplayerServer();
                check(output,!enabled,"Server timing starts off in the actual native trial configuration");
                check(output,RaichiClient.MODULES.get("tps")!=null&&RaichiClient.HUD.widget("tps")!=null,"Server timing is registered as an independent movable native HUD module");
                check(output,KeyBindingHelper.getBoundKeyOf(RaichiClient.clientKeyMappings().get("tps")).equals(InputConstants.UNKNOWN),"Server timing inherits an unbound native module key by default");
                initial=owned.submit(()->nativeState(owned));next(1);
            }
            case 1->{
                if(!done(initial))return false;original=initial.join();
                check(output,original.rate==20&&!original.frozen&&original.steps==0&&!original.sprint&&!original.paused,"Generated server starts with normal unfrozen non-sprinting native tick state");
                mc.debugEntries.setOverlayVisible(false);mc.options.hideGui=false;c.serverTimingShowTarget=true;c.serverTimingShowWork=true;mc.setScreen(ModuleSettingsScreen.forModule(null,"tps"));next(2);
            }
            case 2->{
                if(ticks<15)return false;
                if(uiStep==0){if(!pressSetting(mc,"Enabled"))return false;check(output,c.enabled("tps"),"Actual native Enabled input activates server timing");uiStep++;ticks=0;return false;}
                String label=uiStep<3?"Show native target rate":"Show local average tick work";
                if(uiStep<5){if(!pressSetting(mc,label))return false;boolean expected=uiStep%2==0;check(output,(uiStep<3?c.serverTimingShowTarget:c.serverTimingShowWork)==expected,"Actual native timing content toggle round trip "+uiStep);uiStep++;ticks=0;return false;}
                var portable=ClientProfileSettings.capture(c);
                check(output,portable.preferences.get("serverTimingShowTarget").getAsBoolean()&&portable.preferences.get("serverTimingShowWork").getAsBoolean(),"Timing content preferences are captured by the real portable profile implementation");
                capture.accept("49-server-timing-settings.png",()->{c.placement("tps").labelVisible=false;mc.setScreen(null);next(3);});
            }
            case 3->{
                var local=snapshot("local");var observed=snapshot("observed");if(!live(local,20)||!live(observed,20))return false;
                // Allow the documented4Hz format cache to catch up with the model.
                var lines=ServerTickTelemetry.lines(mc);if(lines.isEmpty()||!lines.getFirst().startsWith("Local measured "))return false;
                check(output,observed.source()==ServerTickTimingModel.Source.OBSERVED_GAME_CLOCK,"Real original time-packet handling warms the independent observed-clock estimator");
                check(output,observed.announcedTarget().orElseThrow()==20,"Original native ticking-state packets supply the announced target without a default20 substitution");
                check(output,local.source()==ServerTickTimingModel.Source.LOCAL_SERVER_LOOP&&local.averageTickWorkMillis().isPresent(),"Owned server-thread copies supply local wall-rate and separate native tick-work time");
                check(output,HudTextParts.split(lines.getFirst()).value().equals(lines.getFirst()),"Actual timing readout retains measurement provenance when ordinary labels are hidden");
                capture.accept("50-server-timing-live.png",()->{action=owned.submit(()->owned.tickRateManager().setTickRate(10));next(4);});
            }
            case 4->{
                if(!done(action))return false;var local=snapshot("local");var observed=snapshot("observed");if(!live(local,10)||!live(observed,10)||!ServerTickTelemetry.lines(mc).contains("Local target 10.0 tick/s"))return false;
                check(output,local.ticksPerSecond().orElseThrow()<16&&observed.ticksPerSecond().orElseThrow()<16,"Native non20 target changes both actual timing paths without assuming20 ticks per packet");
                capture.accept("51-server-timing-rate10.png",()->{action=owned.submit(()->owned.tickRateManager().setFrozen(true));next(5);});
            }
            case 5->{
                if(!done(action))return false;var local=snapshot("local");var observed=snapshot("observed");if(local.phase()!=ServerTickTimingModel.Phase.FROZEN||observed.phase()!=ServerTickTimingModel.Phase.FROZEN||!readout(mc,"frozen"))return false;
                check(output,local.ticksPerSecond().isEmpty()&&observed.ticksPerSecond().isEmpty(),"Actual server freeze and original state packets replace rates with explicit Frozen states");
                capture.accept("52-server-timing-frozen.png",()->{action=owned.submit(()->{if(!owned.tickRateManager().stepGameIfPaused(80))throw new AssertionError("Native step request rejected");});next(6);});
            }
            case 6->{
                if(!done(action))return false;var local=snapshot("local");var observed=snapshot("observed");if(local.phase()!=ServerTickTimingModel.Phase.STEPPING||observed.phase()!=ServerTickTimingModel.Phase.STEPPING||!readout(mc,"stepping"))return false;
                check(output,local.ticksPerSecond().isEmpty()&&observed.ticksPerSecond().isEmpty(),"Actual native step API and step packet handler preserve explicit nonnumeric Stepping states");
                capture.accept("53-server-timing-stepping.png",()->{action=owned.submit(()->{var t=owned.tickRateManager();t.stopStepping();t.setFrozen(false);t.setTickRate(original.rate);});mc.setScreen(new PauseScreen(true));next(7);});
            }
            case 7->{
                if(!done(action)||!mc.isPaused()||snapshot("local").phase()!=ServerTickTimingModel.Phase.PAUSED||!readout(mc,"paused"))return false;
                check(output,snapshot("local").ticksPerSecond().isEmpty(),"Original pause menu produces an actual owned-server Paused state instead of a zero rate");
                capture.accept("54-server-timing-paused.png",()->{mc.setScreen(null);next(8);});
            }
            case 8->{
                if(!sprintRequested){if(mc.isPaused())return false;sprintAt=System.nanoTime();action=owned.submit(()->{var rate=owned.tickRateManager();boolean previous=rate.requestGameToSprint(100_000);return new boolean[]{previous,rate.isSprinting()};});emergencyStop=CompletableFuture.runAsync(()->owned.execute(()->owned.tickRateManager().stopSprinting()),CompletableFuture.delayedExecutor(4,java.util.concurrent.TimeUnit.SECONDS));sprintRequested=true;return false;}
                if(System.nanoTime()-sprintAt>5_000_000_000L)throw new AssertionError("Bounded native sprint was not sampled within five seconds");
                if(!done(action)||snapshot("local").phase()!=ServerTickTimingModel.Phase.SPRINTING||!readout(mc,"sprinting"))return false;
                var nativeRequest=(boolean[])action.join();check(output,!nativeRequest[0]&&nativeRequest[1],"Actual native sprint request returns its prior state and enters sprinting");
                check(output,snapshot("local").ticksPerSecond().isEmpty(),"Actual owned-server sprint mode is explicit and does not become a fabricated high TPS");
                capture.accept("55-server-timing-sprinting.png",()->{action=owned.submit(()->{owned.tickRateManager().stopSprinting();owned.tickRateManager().setTickRate(original.rate);});next(9);});
            }
            case 9->{
                if(!done(action)||!live(snapshot("local"),original.rate)||!live(snapshot("observed"),original.rate)||!readout(mc,"Local measured "))return false;
                check(output,ServerTickTelemetry.lines(mc).getFirst().startsWith("Local measured "),"Timing recovers to a fresh normal source after native sprint ends");
                capture.accept("56-server-timing-restored.png",()->{restore(mc);next(10);});
            }
            case 10->{
                if(!done(restored)||((LocalTickSampleGate<?>)field("requests")).pending())return false;var result=restored.join();
                if(!result.equals(original)){restored=owned.submit(()->nativeState(owned));return false;}
                check(output,result.equals(original),"Timing fixture restores the exact original native rate/freeze/step/sprint/pause state");
                check(output,c.enabled("tps")==enabled&&c.serverTimingShowTarget==target&&c.serverTimingShowWork==work,"Timing fixture restores its owned client preferences");
                check(output,snapshot("local").anchors()==0&&snapshot("observed").anchors()==0,"Disabling timing clears current measurement history and pending reads");
                Files.writeString(mc.gameDirectory.toPath().resolve("server-timing-verification.json"),"{\"status\":\"PASS\",\"checks\":"+assertions+",\"scope\":\"Actual owned integrated-server native tick APIs and original local packet dispatch, module/UI/profile/provenance/default rules, non20 rate, freeze, step, pause, bounded sprint and exact restoration. No external server connection or performance benchmark.\"}\n");next(11);return true;
            }
            default->{return true;}
        }
        return false;
    }
    void restore(Minecraft mc){
        if(!captured)return;captured=false;if(emergencyStop!=null)emergencyStop.cancel(false);mc.setScreen(null);var c=RaichiClient.CONFIG;c.modules.put("tps",enabled);c.serverTimingShowTarget=target;c.serverTimingShowWork=work;c.hud.put("tps",placement);mc.debugEntries.setOverlayVisible(overlay);mc.options.hideGui=hideGui;c.save();
        if(original!=null&&owned!=null)restored=owned.submit(()->{var t=owned.tickRateManager();t.stopSprinting();t.stopStepping();t.setTickRate(original.rate);t.setFrozen(original.frozen);if(original.steps>0)t.stepGameIfPaused(original.steps);return nativeState(owned);});
    }
}
