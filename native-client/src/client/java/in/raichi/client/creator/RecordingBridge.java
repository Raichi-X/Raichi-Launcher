package in.raichi.client.creator;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import java.lang.ref.WeakReference;
import java.lang.reflect.Field;
import java.nio.file.Path;

/** Optional Replay Mod bridge: invokes the original controls, never replaces its recorder. */
public final class RecordingBridge {
    private static WeakReference<Object> controls=new WeakReference<>(null), owner=new WeakReference<>(null);
    private static Object listener;
    private static long nextSample,duration;
    private static String state="Replay Mod not installed",error="";
    /** The provider owns this indicator even when Raichi's optional controls are off. */
    public enum NativeIndicator { ABSENT,HIDDEN,VISIBLE,UNKNOWN;
        public boolean reservesTop(){return this==VISIBLE||this==UNKNOWN;}
    }
    private static NativeIndicator nativeIndicator=NativeIndicator.ABSENT;
    private static Object indicatorLevel,indicatorPlayer;
    private static long nextIndicatorSample;
    private RecordingBridge(){ }
    public static void observe(Object value,Object packetListener){controls=new WeakReference<>(value);owner=new WeakReference<>(packetListener);}
    private static Object singleton(String name)throws ReflectiveOperationException{return Class.forName(name).getField("instance").get(null);}
    private static Object call(Object object,String name)throws ReflectiveOperationException{return object.getClass().getMethod(name).invoke(object);}
    public static void tick(Minecraft mc){
        indicatorContext(mc);
        long now=System.currentTimeMillis();if(now<nextSample)return;nextSample=now+250;
        if(!RaichiClient.CONFIG.replayIntegrationEnabled||!RaichiClient.INTEGRATIONS.loaded("replaymod")){listener=null;duration=0;state="Replay Mod not installed / disabled";return;}
        try{
            Object recording=singleton("com.replaymod.recording.ReplayModRecording");
            Object connection=call(recording,"getConnectionEventHandler");listener=call(connection,"getPacketListener");
            duration=listener==null?0:((Number)call(listener,"getCurrentDuration")).longValue();
            Object value=controls.get();
            state=listener==null?"Ready · not recording":value!=null&&owner.get()==listener?
                Boolean.TRUE.equals(call(value,"isStopped"))?"Stopped":Boolean.TRUE.equals(call(value,"isPaused"))?"Paused":"Recording":"Replay session active";
            error="";
        }catch(ReflectiveOperationException|LinkageError ex){listener=null;state="Replay API unavailable";error=ex.getClass().getSimpleName();}
    }
    public static boolean available(){return RaichiClient.CONFIG.replayIntegrationEnabled&&RaichiClient.INTEGRATIONS.loaded("replaymod");}
    public static boolean session(){return available()&&listener!=null;}
    public static boolean controlsReady(){return session()&&controls.get()!=null&&owner.get()==listener;}
    public static boolean recording(){return session()&&!(state.equals("Stopped")||state.equals("Paused"));}
    /** Read-only Replay HUD observation, bounded to four public-API samples per second. */
    public static NativeIndicator nativeIndicator(Minecraft mc){
        indicatorContext(mc);
        if(mc.level==null||mc.player==null||!RaichiClient.INTEGRATIONS.loaded("replaymod"))return nativeIndicator=NativeIndicator.ABSENT;
        long now=System.nanoTime();if(nextIndicatorSample!=0&&now<nextIndicatorSample)return nativeIndicator;
        nextIndicatorSample=now+250_000_000L;
        try{
            Object core=singleton("com.replaymod.core.ReplayMod"),registry=call(core,"getSettingsRegistry");
            Class<?> settingKey=Class.forName("com.replaymod.core.SettingsRegistry$SettingKey");
            Object indicator=Class.forName("com.replaymod.recording.Setting").getField("INDICATOR").get(null);
            Object enabled=registry.getClass().getMethod("get",settingKey).invoke(registry,indicator);
            if(!(enabled instanceof Boolean))return nativeIndicator=NativeIndicator.UNKNOWN;
            if(Boolean.FALSE.equals(enabled))return nativeIndicator=NativeIndicator.HIDDEN;
            Object recording=singleton("com.replaymod.recording.ReplayModRecording");
            Object packetListener=call(call(recording,"getConnectionEventHandler"),"getPacketListener");
            if(packetListener==null)return nativeIndicator=NativeIndicator.HIDDEN;
            Object value=controls.get();
            if(value==null||owner.get()!=packetListener)return nativeIndicator=NativeIndicator.UNKNOWN;
            // Replay renders both RECORDING and PAUSED; only stopped hides it.
            Object stopped=call(value,"isStopped");
            return nativeIndicator=stopped instanceof Boolean?(Boolean.TRUE.equals(stopped)?NativeIndicator.HIDDEN:NativeIndicator.VISIBLE):NativeIndicator.UNKNOWN;
        }catch(ReflectiveOperationException|RuntimeException|LinkageError ex){
            // A loaded provider with an unrecognised API keeps a conservative slot.
            return nativeIndicator=NativeIndicator.UNKNOWN;
        }
    }
    /** Clear old world/player references even when debug and optional Replay controls are off. */
    private static void indicatorContext(Minecraft mc){
        if(indicatorLevel!=mc.level||indicatorPlayer!=mc.player){
            indicatorLevel=mc.level;indicatorPlayer=mc.player;nextIndicatorSample=0;nativeIndicator=NativeIndicator.UNKNOWN;
        }
        if(mc.level==null||mc.player==null)nativeIndicator=NativeIndicator.ABSENT;
    }
    public static String summary(){return state+(duration>0?" · "+time(duration):"");}
    public static String time(long ms){long s=Math.max(0,ms)/1000;return String.format(java.util.Locale.ROOT,"%02d:%02d:%02d",s/3600,s/60%60,s%60);}
    public static String error(){return error;}
    public static String marker(String label){
        if(listener==null)return "No active replay recording";
        try{String name=label==null||label.isBlank()?"Raichi marker":label.strip();listener.getClass().getMethod("addMarker",String.class).invoke(listener,name.substring(0,Math.min(80,name.length())));return "Marker added at "+time(duration);}
        catch(ReflectiveOperationException ex){return "Marker unavailable in this Replay Mod build";}
    }
    public static String control(boolean pause){
        Object value=controls.get();if(value==null||owner.get()!=listener||listener==null)return "Open the native recording controls in the pause menu";
        try{
            Field field=value.getClass().getDeclaredField(pause?"buttonPauseResume":"buttonStartStop");field.setAccessible(true);
            Object button=field.get(value);
            if(!Boolean.TRUE.equals(call(button,"isEnabled")))return "This recording action is unavailable";
            Class<?> click=Class.forName("com.replaymod.lib.de.johni0702.minecraft.gui.function.Click");
            button.getClass().getMethod("onClick",click).invoke(button,click.getConstructor(int.class,int.class,int.class,int.class).newInstance(0,0,0,0));nextSample=0;tick(Minecraft.getInstance());return summary();
        }catch(ReflectiveOperationException|RuntimeException ex){return "Use Replay Mod's native pause-menu controls";}
    }
    public static String viewer(){
        try{Object mod=singleton("com.replaymod.replay.ReplayModReplay");Object gui=Class.forName("com.replaymod.replay.gui.screen.GuiReplayViewer").getConstructor(mod.getClass()).newInstance(mod);call(gui,"display");return "Replay viewer opened";}
        catch(ReflectiveOperationException|LinkageError ex){return "Install a compatible Replay Mod to open its viewer";}
    }
    public static String settings(Screen parent){
        try{Object core=singleton("com.replaymod.core.ReplayMod"),registry=call(core,"getSettingsRegistry");Object gui=Class.forName("com.replaymod.core.gui.GuiReplaySettings").getConstructor(Screen.class,registry.getClass()).newInstance(parent,registry);call(gui,"display");return "Replay settings opened";}
        catch(ReflectiveOperationException|LinkageError ex){return "Replay settings API unavailable; use the original Mods entry";}
    }
    public static Path folder(){
        try{Object core=singleton("com.replaymod.core.ReplayMod");return (Path)call(core.getClass().getField("folders").get(core),"getReplayFolder");}
        catch(ReflectiveOperationException|LinkageError ex){return Minecraft.getInstance().gameDirectory.toPath().resolve("replay_recordings");}
    }
}
