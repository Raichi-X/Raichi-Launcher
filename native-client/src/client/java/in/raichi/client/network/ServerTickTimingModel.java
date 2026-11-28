package in.raichi.client.network;

import java.util.ArrayDeque;
import java.util.Objects;
import java.util.OptionalDouble;

/** Pure timing model. No client/server APIs, wall clock, file access or network calls. */
public final class ServerTickTimingModel {
    public enum Source { OBSERVED_GAME_CLOCK, LOCAL_SERVER_LOOP }
    public enum Phase { COLLECTING,LIVE,STALE,FROZEN,STEPPING,PAUSED,SPRINTING,UNSTABLE }
    public record Snapshot(Source source,Phase phase,OptionalDouble ticksPerSecond,
        OptionalDouble announcedTarget,OptionalDouble averageTickWorkMillis,int anchors,long progressAgeNanos){ }
    private record Anchor(long counter,long nanos){ }
    private record State(double target,boolean frozen,boolean stepping,boolean paused,boolean sprinting){
        State {target=Double.isFinite(target)&&target>=1&&target<=10_000?target:Double.NaN;}
        static State unknown(){return new State(Double.NaN,false,false,false,false);}
    }
    private static final long SECOND=1_000_000_000L,MIN_ANCHOR=SECOND/4,MIN_WARM=2*SECOND;
    private static final int MAX_ANCHORS=32;
    private final Source source;
    private final ArrayDeque<Anchor> history=new ArrayDeque<>();
    private State state=State.unknown();
    private boolean seen,unstable,localStateSeen;
    private long lastCounter,lastSeenAt,lastProgressAt,lastLocalStateAt,workNanos=-1;

    public ServerTickTimingModel(Source source){this.source=Objects.requireNonNull(source);}
    /** Connection reset: drop every value and any previous server announcement. */
    public void reset(){state=State.unknown();localStateSeen=false;clear(false);}
    /** Level/dimension reset: observations stop crossing contexts; connection-wide announcement may remain. */
    public void resetObservations(){localStateSeen=false;if(source==Source.LOCAL_SERVER_LOOP)state=State.unknown();clear(false);}
    /** Only actual native ticking-state/step packets may call this for a remote connection. */
    public void announceState(double target,boolean frozen,boolean stepping){
        if(source!=Source.OBSERVED_GAME_CLOCK)throw new IllegalStateException("Local state belongs to the server-thread sample");
        updateState(new State(target,frozen,stepping,false,false));
    }
    /** Feed raw packet gameTime. dayTime and a supposed fixed ticks-per-packet value are deliberately absent. */
    public void observeGameTime(long gameTime,long receivedNanos){
        if(source!=Source.OBSERVED_GAME_CLOCK)throw new IllegalStateException("Game-clock observations belong to their own source");
        observe(gameTime,receivedNanos);
    }
    /** One immutable copy made on the owned integrated server thread, at most once per second. */
    public void observeLocal(long tickCount,long sampledNanos,long nativeAverageTickWorkNanos,double target,
        boolean frozen,boolean stepping,boolean paused,boolean sprinting){
        if(source!=Source.LOCAL_SERVER_LOOP)throw new IllegalStateException("Remote clock cannot claim a local-server measurement");
        // Reject late/duplicate copies before changed flags can erase ordering evidence.
        if(localStateSeen){try{if(Math.subtractExact(sampledNanos,lastLocalStateAt)<=0)return;}catch(ArithmeticException overflow){return;}}
        updateState(new State(target,frozen,stepping,paused,sprinting));
        localStateSeen=true;lastLocalStateAt=sampledNanos;
        observe(tickCount,sampledNanos);
        workNanos=nativeAverageTickWorkNanos>=0?nativeAverageTickWorkNanos:-1;
    }
    private void updateState(State next){if(!state.equals(next)){state=next;clear(false);}}
    private void clear(boolean unsteady){history.clear();seen=false;unstable=unsteady;lastCounter=lastSeenAt=lastProgressAt=0;workNanos=-1;}
    private void baseline(long counter,long nanos,boolean unsteady){
        clear(unsteady);seen=true;lastCounter=counter;lastSeenAt=lastProgressAt=nanos;history.addLast(new Anchor(counter,nanos));
    }
    private void observe(long counter,long nanos){
        if(counter<0){clear(true);return;}
        if(!seen){baseline(counter,nanos,unstable);return;}
        long elapsed,progressElapsed,delta;
        try{elapsed=Math.subtractExact(nanos,lastSeenAt);progressElapsed=Math.subtractExact(nanos,lastProgressAt);delta=Math.subtractExact(counter,lastCounter);}
        catch(ArithmeticException overflow){baseline(counter,nanos,true);return;}
        if(elapsed<0||delta<0){baseline(counter,nanos,true);return;}
        lastSeenAt=nanos;
        // Repeated/forced sync for the same world tick is not evidence of fresh progress.
        if(delta==0)return;
        if(progressElapsed<=0){baseline(counter,nanos,true);return;}
        if(progressElapsed>staleNanos()){baseline(counter,nanos,false);return;}
        double instantaneous=delta*(double)SECOND/progressElapsed;
        double ceiling=Double.isFinite(state.target)?state.target*2:20_000;
        // Extreme discontinuity is not a valid timing interval. Remote window quality is checked separately.
        if(!Double.isFinite(instantaneous)||instantaneous>ceiling){baseline(counter,nanos,true);return;}
        lastCounter=counter;lastProgressAt=nanos;
        Anchor previous=history.getLast();
        if(nanos-previous.nanos>=MIN_ANCHOR){
            history.addLast(new Anchor(counter,nanos));
            while(history.size()>MAX_ANCHORS)history.removeFirst();
            long window=Math.max(8*SECOND,3*expectedInterval());
            while(history.size()>2&&nanos-history.getFirst().nanos>window)history.removeFirst();
        }
        if(warm())unstable=false;
    }
    private boolean warm(){return history.size()>=3&&history.getLast().nanos-history.getFirst().nanos>=MIN_WARM;}
    private long expectedInterval(){
        if(source==Source.LOCAL_SERVER_LOOP||!Double.isFinite(state.target))return SECOND;
        // Vanilla normally synchronizes every 20 server-loop ticks; this only tunes expiry, never the measured numerator.
        return Math.max(1,(long)Math.ceil(20.0*SECOND/state.target));
    }
    public long staleNanos(){return Math.max(5*SECOND,3*expectedInterval());}
    public Snapshot snapshot(long nowNanos){
        long age=0;
        try{if(seen){age=Math.subtractExact(nowNanos,lastProgressAt);if(age<0||Math.subtractExact(nowNanos,lastSeenAt)<0)return result(Phase.UNSTABLE,OptionalDouble.empty(),0);}}
        catch(ArithmeticException overflow){return result(Phase.UNSTABLE,OptionalDouble.empty(),0);}
        if(source==Source.LOCAL_SERVER_LOOP&&localStateSeen){
            long stateAge;try{stateAge=Math.subtractExact(nowNanos,lastLocalStateAt);}catch(ArithmeticException overflow){return result(Phase.UNSTABLE,OptionalDouble.empty(),age);}
            if(stateAge<0)return result(Phase.UNSTABLE,OptionalDouble.empty(),age);
            if(stateAge>staleNanos())return result(Phase.STALE,OptionalDouble.empty(),age);
        }
        if(state.paused)return result(Phase.PAUSED,OptionalDouble.empty(),age);
        if(state.sprinting)return result(Phase.SPRINTING,OptionalDouble.empty(),age);
        if(state.stepping)return result(Phase.STEPPING,OptionalDouble.empty(),age);
        if(state.frozen)return result(Phase.FROZEN,OptionalDouble.empty(),age);
        if(seen&&age>staleNanos())return result(Phase.STALE,OptionalDouble.empty(),age);
        if(!warm())return result(unstable?Phase.UNSTABLE:Phase.COLLECTING,OptionalDouble.empty(),age);
        Anchor first=history.getFirst(),last=history.getLast();
        double rate=(last.counter-first.counter)*(double)SECOND/(last.nanos-first.nanos);
        if(!Double.isFinite(rate)||rate<=0)return result(Phase.UNSTABLE,OptionalDouble.empty(),age);
        // A known target is a quality reference, never the displayed measured numerator or a numeric clamp.
        // Above-target delivery can be queued packets/catch-up/remote sprint; no cause is asserted.
        if(source==Source.OBSERVED_GAME_CLOCK&&Double.isFinite(state.target)&&rate>state.target*1.25)return result(Phase.UNSTABLE,OptionalDouble.empty(),age);
        return result(Phase.LIVE,OptionalDouble.of(rate),age);
    }
    private Snapshot result(Phase phase,OptionalDouble rate,long age){
        return new Snapshot(source,phase,rate,Double.isFinite(state.target)?OptionalDouble.of(state.target):OptionalDouble.empty(),
            source==Source.LOCAL_SERVER_LOOP&&phase==Phase.LIVE&&workNanos>=0?OptionalDouble.of(workNanos/1_000_000.0):OptionalDouble.empty(),history.size(),age);
    }
}
