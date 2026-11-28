package in.raichi.client.creator;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import java.lang.reflect.Method;

/** Read-only public Simple Voice Chat API. Never changes capture, sockets or mute state. */
public final class VoiceBridge {
    private static volatile Object api;
    private static volatile Method disconnected,disabled,muted,talking,whispering;
    private static volatile String failure="";
    private static long nextSample;
    private static String state="Voice provider not installed";
    private VoiceBridge(){ }
    public static void attach(Object clientApi){
        try{
            Class<?> contract=Class.forName("de.maxhenkel.voicechat.api.VoicechatClientApi",false,clientApi.getClass().getClassLoader());
            if(!contract.isInstance(clientApi))return;
            disconnected=contract.getMethod("isDisconnected");disabled=contract.getMethod("isDisabled");
            muted=contract.getMethod("isMuted");talking=contract.getMethod("isTalking");whispering=contract.getMethod("isWhispering");
            api=clientApi;failure="";nextSample=0;
        }catch(ReflectiveOperationException|LinkageError e){unavailable(e);}
    }
    public static void unavailable(Throwable e){failure=e.getClass().getSimpleName();api=null;}
    public static void tick(Minecraft mc){
        long now=System.currentTimeMillis();if(now<nextSample)return;nextSample=now+250;
        if(!RaichiClient.CONFIG.voiceIntegrationEnabled){state="Voice integration disabled";return;}
        if(!RaichiClient.INTEGRATIONS.loaded("voicechat")){state="Simple Voice Chat not installed";return;}
        if(mc.player==null){state="Voice ready · join a world";return;}
        Object current=api;
        if(current==null){state=failure.isEmpty()?"Voice API waiting for initialization":"Voice API unavailable";return;}
        try{
            state=Boolean.TRUE.equals(disconnected.invoke(current))?"Voice disconnected":
                Boolean.TRUE.equals(disabled.invoke(current))?"Voice disabled":
                Boolean.TRUE.equals(muted.invoke(current))?"Microphone muted":
                Boolean.TRUE.equals(whispering.invoke(current))?"Whispering":
                Boolean.TRUE.equals(talking.invoke(current))?"Speaking":"Voice connected · ready";
        }catch(ReflectiveOperationException|LinkageError e){unavailable(e);state="Voice API unavailable";}
    }
    public static String summary(){return state;}
    public static String error(){return failure;}
}
