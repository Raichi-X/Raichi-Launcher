package in.raichi.client.network;

import in.raichi.client.RaichiClient;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.client.server.IntegratedServer;
import net.minecraft.network.protocol.game.ClientboundSetTimePacket;
import net.minecraft.network.protocol.game.ClientboundTickingStatePacket;
import net.minecraft.network.protocol.game.ClientboundTickingStepPacket;
import java.util.List;
import java.util.Objects;

/** Passive client-thread timing. No outgoing packets, persistent history or server scans. */
public final class ServerTickTelemetry {
    private static final ServerTickTimingModel observed=new ServerTickTimingModel(ServerTickTimingModel.Source.OBSERVED_GAME_CLOCK);
    private static final ServerTickTimingModel local=new ServerTickTimingModel(ServerTickTimingModel.Source.LOCAL_SERVER_LOOP);
    private static final LocalTickSampleGate<LocalCopy> requests=new LocalTickSampleGate<>();
    private record LocalCopy(long ticks,long nanos,long work,double target,boolean frozen,boolean stepping,boolean paused,boolean sprinting){ }
    private static ClientPacketListener connection;
    private static ClientLevel level;
    private static IntegratedServer server;
    private static Object dimension;
    private static boolean initialized,failed,announced,frozen,stepping,collecting;
    private static double target=Double.NaN;
    private static boolean formatted,cachedTarget,cachedWork;
    private static long formattedAt;
    private static List<String> cachedLines=List.of();
    private ServerTickTelemetry(){ }
    public static void initialize(){
        if(initialized)return;initialized=true;
        ClientTickEvents.END_CLIENT_TICK.register(mc->{try{tick(mc);}catch(RuntimeException|LinkageError error){failure(error);}});
    }
    private static boolean context(Minecraft mc){
        var nextConnection=mc.getConnection();var nextLevel=mc.level;var nextServer=mc.getSingleplayerServer();
        if(failed||mc.player==null||nextConnection==null||nextLevel==null){
            if(connection!=null||level!=null||server!=null){connection=null;level=null;server=null;dimension=null;requests.invalidate();observed.reset();local.reset();announced=frozen=stepping=collecting=false;target=Double.NaN;formatted=false;cachedLines=List.of();}
            return false;
        }
        boolean newConnection=connection!=nextConnection;
        if(newConnection||level!=nextLevel||server!=nextServer||!Objects.equals(dimension,nextLevel.dimension())){
            connection=nextConnection;level=nextLevel;server=nextServer;dimension=nextLevel.dimension();requests.invalidate();local.reset();formatted=false;cachedLines=List.of();
            if(newConnection){observed.reset();announced=frozen=stepping=false;target=Double.NaN;}else observed.resetObservations();
        }
        return true;
    }
    private static boolean collecting(){
        boolean enabled=RaichiClient.effectiveEnabled("tps");
        if(collecting!=enabled){formatted=false;cachedLines=List.of();}
        if(collecting&&!enabled){requests.invalidate();observed.resetObservations();local.reset();}
        collecting=enabled;return enabled;
    }
    private static void tick(Minecraft mc){
        if(!context(mc))return;
        if(!collecting())return;
        if(announced&&frozen){boolean next=level.tickRateManager().isSteppingForward();if(next!=stepping){stepping=next;observed.announceState(target,frozen,stepping);}}
        if(server==null)return;
        long now=System.nanoTime();
        requests.poll(now).ifPresent(copy->{
            long age;try{age=Math.subtractExact(now,copy.nanos);}catch(ArithmeticException overflow){return;}
            if(age<0||age>5_000_000_000L)return;
            local.observeLocal(copy.ticks,copy.nanos,copy.work,copy.target,copy.frozen,copy.stepping,copy.paused,copy.sprinting);
        });
        var owned=server;
        requests.request(now,()->owned.submit(()->{
            var timing=owned.tickRateManager();
            return new LocalCopy(Integer.toUnsignedLong(owned.getTickCount()),System.nanoTime(),owned.getAverageTickTimeNanos(),timing.tickrate(),timing.isFrozen(),timing.isSteppingForward(),owned.isPaused(),timing.isSprinting());
        }));
    }
    private static boolean accepts(Minecraft mc,ClientPacketListener listener){return listener==mc.getConnection()&&context(mc);}
    public static void time(ClientPacketListener listener,ClientboundSetTimePacket packet){
        try{var mc=Minecraft.getInstance();if(accepts(mc,listener)&&collecting())observed.observeGameTime(packet.gameTime(),System.nanoTime());}catch(RuntimeException|LinkageError error){failure(error);}
    }
    public static void state(ClientPacketListener listener,ClientboundTickingStatePacket packet){
        try{var mc=Minecraft.getInstance();if(!accepts(mc,listener))return;collecting();announced=true;target=packet.tickRate();frozen=packet.isFrozen();stepping=frozen&&level.tickRateManager().isSteppingForward();observed.announceState(target,frozen,stepping);}catch(RuntimeException|LinkageError error){failure(error);}
    }
    public static void step(ClientPacketListener listener,ClientboundTickingStepPacket packet){
        try{var mc=Minecraft.getInstance();if(!accepts(mc,listener)||!announced)return;stepping=frozen&&level.tickRateManager().isSteppingForward();observed.announceState(target,frozen,stepping);}catch(RuntimeException|LinkageError error){failure(error);}
    }
    public static List<String> lines(Minecraft mc){
        try{
            if(!context(mc)||!collecting())return List.of();var c=RaichiClient.CONFIG;long now=System.nanoTime();
            if(!formatted||now-formattedAt<0||now-formattedAt>=250_000_000L||cachedTarget!=c.serverTimingShowTarget||cachedWork!=c.serverTimingShowWork){
                cachedLines=ServerTickTimingText.lines((server==null?observed:local).snapshot(now),c.serverTimingShowTarget,c.serverTimingShowWork);
                formatted=true;formattedAt=now;cachedTarget=c.serverTimingShowTarget;cachedWork=c.serverTimingShowWork;
            }
            return cachedLines;
        }
        catch(RuntimeException|LinkageError error){failure(error);return List.of("Timing · unavailable");}
    }
    private static void failure(Throwable error){if(!failed){failed=true;connection=null;level=null;server=null;dimension=null;requests.invalidate();observed.reset();local.reset();formatted=false;cachedLines=List.of();RaichiClient.reportError("server-timing",error);}}
}
