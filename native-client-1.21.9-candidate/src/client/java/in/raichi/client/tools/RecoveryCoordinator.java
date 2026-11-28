package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.gui.screens.DisconnectedScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.resolver.ServerAddress;
import net.minecraft.network.chat.Component;
import java.util.Locale;

/** Reconnects only a previously joined multiplayer server, after an opted-in disconnect. */
public final class RecoveryCoordinator {
    private static final RecoverySchedule SCHEDULE=new RecoverySchedule();
    private static ServerData joinedServer;
    private static Screen attached,parent;
    private static Button retryButton,stopButton;
    private static boolean ownRetry;
    private RecoveryCoordinator(){}
    private static long now(){return System.nanoTime()/1_000_000;}
    public static RecoverySchedule.Settings settings(){var c=RaichiClient.CONFIG;return new RecoverySchedule.Settings(c.reconnectInitialSeconds,c.reconnectIncreasingDelay?c.reconnectIncrementSeconds:0,c.reconnectMaximumSeconds,c.reconnectAttempts);}
    public static void onConnectionStarting(){if(!ownRetry){joinedServer=null;attached=null;parent=null;retryButton=null;stopButton=null;SCHEDULE.success();}}
    private static boolean accessRejected(Component reason){String text=reason.getString().toLowerCase(Locale.ROOT);return text.matches("(?s).*(banned|whitelist|white.list|invalid session|not authenticated|failed to verify|authentication|logged in elsewhere|kicked).*");}
    public static boolean attach(Screen screen,Screen returnTo,Component reason){
        retryButton=null;stopButton=null;
        if(!RaichiClient.effectiveEnabled("auto_reconnect")||joinedServer==null||joinedServer.isRealm()||accessRejected(reason)){SCHEDULE.stop();return false;}
        if(attached!=screen){attached=screen;parent=returnTo;if(SCHEDULE.state()==RecoverySchedule.State.CONNECTING)SCHEDULE.failed(now());else if(SCHEDULE.state()==RecoverySchedule.State.IDLE)SCHEDULE.arm(now(),settings());}
        return SCHEDULE.state()!=RecoverySchedule.State.IDLE;
    }
    public static void bind(Button retry,Button stop){retryButton=retry;stopButton=stop;labels();}
    public static void stop(){SCHEDULE.stop();labels();}
    public static void requestNow(){SCHEDULE.requestNow(now());}
    public static String status(){return switch(SCHEDULE.state()){case WAITING->"Retry in "+SCHEDULE.remainingSeconds(now())+"s";case CONNECTING->"Connecting…";case EXHAUSTED->"Retries finished";case STOPPED->"Reconnect stopped";default->"Reconnect is idle";};}
    private static void labels(){if(retryButton!=null){retryButton.setMessage(Component.literal(status()));retryButton.active=SCHEDULE.state()==RecoverySchedule.State.WAITING;}if(stopButton!=null){stopButton.setMessage(Component.literal("Stop · "+SCHEDULE.attempts()+"/"+SCHEDULE.limit()));stopButton.active=SCHEDULE.active();}}
    public static void tick(Minecraft mc){
        if(mc.player!=null&&mc.level!=null){
            var current=mc.getCurrentServer();if(!mc.hasSingleplayerServer()&&current!=null&&!current.isRealm()){
                if(joinedServer==null||!joinedServer.ip.equals(current.ip)){joinedServer=new ServerData(current.name,current.ip,current.type());joinedServer.copyFrom(current);}
            }else joinedServer=null;
            SCHEDULE.success();attached=null;parent=null;retryButton=null;stopButton=null;return;
        }
        if(!RaichiClient.effectiveEnabled("auto_reconnect")){SCHEDULE.stop();labels();return;}
        if(SCHEDULE.active()&&!(mc.screen instanceof DisconnectedScreen)&&!(mc.screen instanceof ConnectScreen)){stop();joinedServer=null;return;}
        labels();if(mc.screen!=attached||joinedServer==null||!SCHEDULE.claim(now()))return;
        ownRetry=true;
        try{ConnectScreen.startConnecting(parent,mc,ServerAddress.parseString(joinedServer.ip),joinedServer,false,null);}
        catch(RuntimeException error){SCHEDULE.failed(now());throw error;}
        finally{ownRetry=false;}
    }
}
