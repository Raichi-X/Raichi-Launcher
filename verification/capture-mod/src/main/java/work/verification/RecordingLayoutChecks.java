package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.creator.RecordingBridge;
import in.raichi.client.debug.CompactDebug;
import in.raichi.client.debug.CompactDebugModel;
import net.minecraft.client.Minecraft;
import java.nio.file.Files;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;

/** Actual installed Replay controls/settings, restricted to our generated fixture. */
final class RecordingLayoutChecks {
    static final List<String> NAMES=List.of("recording-visible","recording-paused-small","recording-integration-off","recording-indicator-off","recording-stopped","recording-owner-unknown");
    private static Object controls,listener,registry,indicator;
    private static Method get,set;
    private static boolean saved,integration,indicatorEnabled,stopped,paused,enabled,keepHud,defaultPie;
    private static double scale;
    private static String side;
    private static List<String> fields;
    private static int windowWidth,windowHeight;
    private static Object call(Object target,String name)throws Exception{return target.getClass().getMethod(name).invoke(target);}
    private static boolean state(String name)throws Exception{return Boolean.TRUE.equals(call(controls,name));}
    static void start(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        if(!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))||mc.getSingleplayerServer()==null)throw new AssertionError("Recording layout requires marked generated world");
        Object core=Class.forName("com.replaymod.core.ReplayMod").getField("instance").get(null);
        registry=call(core,"getSettingsRegistry");Class<?> key=Class.forName("com.replaymod.core.SettingsRegistry$SettingKey");
        indicator=Class.forName("com.replaymod.recording.Setting").getField("INDICATOR").get(null);
        get=registry.getClass().getMethod("get",key);set=registry.getClass().getMethod("set",key,Object.class);
        Object recording=Class.forName("com.replaymod.recording.ReplayModRecording").getField("instance").get(null),connection=call(recording,"getConnectionEventHandler");
        listener=call(connection,"getPacketListener");var field=connection.getClass().getDeclaredField("guiControls");field.setAccessible(true);controls=field.get(connection);
        check.accept(listener!=null&&controls!=null,"Recording layout uses Replay's actual generated-world listener and native controls");
        var c=RaichiClient.CONFIG;integration=c.replayIntegrationEnabled;indicatorEnabled=Boolean.TRUE.equals(get.invoke(registry,indicator));stopped=state("isStopped");paused=state("isPaused");
        enabled=c.enabled("compact_debug");keepHud=c.compactDebugKeepHud;scale=c.compactDebugScale;side=c.compactDebugSide;fields=new ArrayList<>(c.compactDebugFields);defaultPie=c.compactDebugDefaultPie;
        windowWidth=mc.getWindow().getWidth();windowHeight=mc.getWindow().getHeight();saved=true;
        c.replayIntegrationEnabled=true;c.modules.put("compact_debug",true);c.compactDebugKeepHud=false;c.compactDebugScale=1;c.compactDebugSide="LEFT";c.compactDebugDefaultPie=false;
        c.compactDebugFields=new ArrayList<>(CompactDebugModel.DEFAULT_FIELDS);mc.setScreen(null);mc.debugEntries.setOverlayVisible(true);set.invoke(registry,indicator,true);
        RecordingBridge.observe(controls,listener);setStopped(false);setPaused(false);
    }
    /** Invoke once, then allow at least 250 ms of real ticks before verify/capture. */
    static void prepare(Minecraft mc,int index)throws Exception{
        switch(index){
            case 0->{}
            case 1->{setPaused(true);NativeUiActions.resize(mc,960,540);}
            case 2->{RaichiClient.CONFIG.replayIntegrationEnabled=false;NativeUiActions.resize(mc,windowWidth,windowHeight);}
            case 3->set.invoke(registry,indicator,false);
            case 4->{RaichiClient.CONFIG.replayIntegrationEnabled=true;set.invoke(registry,indicator,true);setStopped(true);}
            case 5->{setStopped(false);RecordingBridge.observe(null,null);}
            default->throw new IllegalArgumentException("Unknown recording fixture state");
        }
    }
    static void verify(Minecraft mc,int index,BiConsumer<Boolean,String> check)throws Exception{
        boolean expected=index!=3&&index!=4;
        var nativeState=RecordingBridge.nativeIndicator(mc);
        var expectedState=index==5?RecordingBridge.NativeIndicator.UNKNOWN:expected?RecordingBridge.NativeIndicator.VISIBLE:RecordingBridge.NativeIndicator.HIDDEN;
        check.accept(nativeState==expectedState,"Replay indicator observation matches native state: "+NAMES.get(index));
        check.accept(CompactDebug.providerTopInset()==(expected?34:0),"Debug layout reserves only the provider's required top band: "+NAMES.get(index));
        boolean charts=mc.getDebugOverlay().showProfilerChart()||mc.getDebugOverlay().showFpsCharts()||mc.getDebugOverlay().showNetworkCharts();
        var lines=CompactDebugModel.lines(CompactDebug.snapshot(),RaichiClient.CONFIG.compactDebugFields,CompactDebug.privacy(),32);
        var box=CompactDebugModel.layout(mc.getWindow().getGuiScaledWidth(),mc.getWindow().getGuiScaledHeight(),RaichiClient.CONFIG.compactDebugScale,false,lines.size(),charts,CompactDebug.providerTopInset());
        check.accept(box.rows()>0&&box.width()>=72&&box.height()>=56&&box.y()*box.scale()>=(expected?34:0),"Actual gameplay debug geometry clears the native indicator: "+NAMES.get(index));
        check.accept((box.y()+box.height()+3)*box.scale()<=mc.getWindow().getGuiScaledHeight(),"Actual gameplay debug geometry stays inside the viewport: "+NAMES.get(index));
        check.accept(Boolean.TRUE.equals(get.invoke(registry,indicator))==(index!=3),"Raichi's read-only HUD observer preserves Replay's indicator preference: "+NAMES.get(index));
        if(index==1||index==2)check.accept(state("isPaused")&&!state("isStopped"),"Paused native Replay indicator stays reserved: "+NAMES.get(index));
        if(index==2)check.accept(!RaichiClient.CONFIG.replayIntegrationEnabled&&RecordingBridge.nativeIndicator(mc).reservesTop(),"Disabling Raichi Replay controls retains the provider-owned recording space");
        if(index==4)check.accept(state("isStopped"),"Actual original Replay Stop action hides its native indicator");
    }
    static void restore(Minecraft mc)throws Exception{
        if(!saved)return;saved=false;
        RecordingBridge.observe(controls,listener);setStopped(false);setPaused(paused);setStopped(stopped);set.invoke(registry,indicator,indicatorEnabled);
        var c=RaichiClient.CONFIG;c.replayIntegrationEnabled=integration;c.modules.put("compact_debug",enabled);c.compactDebugKeepHud=keepHud;c.compactDebugScale=scale;c.compactDebugSide=side;c.compactDebugFields=fields;c.compactDebugDefaultPie=defaultPie;
        NativeUiActions.resize(mc,windowWidth,windowHeight);
    }
    private static void setStopped(boolean desired)throws Exception{if(state("isStopped")!=desired)click("buttonStartStop");if(state("isStopped")!=desired)throw new AssertionError("Native Replay Stop/Start action rejected");}
    private static void setPaused(boolean desired)throws Exception{if(state("isPaused")!=desired)click("buttonPauseResume");if(state("isPaused")!=desired)throw new AssertionError("Native Replay Pause/Resume action rejected");}
    private static void click(String fieldName)throws Exception{
        var field=controls.getClass().getDeclaredField(fieldName);field.setAccessible(true);Object button=field.get(controls);
        if(!Boolean.TRUE.equals(call(button,"isEnabled")))throw new AssertionError("Native recording control is unavailable: "+fieldName);
        Class<?> click=Class.forName("com.replaymod.lib.de.johni0702.minecraft.gui.function.Click");button.getClass().getMethod("onClick",click).invoke(button,click.getConstructor(int.class,int.class,int.class,int.class).newInstance(0,0,0,0));
    }
}
