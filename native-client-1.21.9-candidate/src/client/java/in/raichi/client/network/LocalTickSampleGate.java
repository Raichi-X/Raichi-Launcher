package in.raichi.client.network;

import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CancellationException;
import java.util.function.Supplier;

/** Client-thread owner of one cancellable local-server read; no executor or blocking wait. */
public final class LocalTickSampleGate<T> {
    private static final long INTERVAL=1_000_000_000L,EXPIRY=5*INTERVAL;
    private record Pending<T>(long generation,long submittedAt,CompletableFuture<T> future){ }
    private Pending<T> pending;
    private long generation,lastAttemptAt;
    private boolean attempted;
    public boolean pending(){return pending!=null;}
    public long generation(){return generation;}
    public void invalidate(){generation++;if(pending!=null)pending.future.cancel(false);pending=null;attempted=false;}
    public boolean request(long now,Supplier<CompletableFuture<T>> start){
        if(pending!=null)return false;
        if(attempted){long elapsed=elapsed(now,lastAttemptAt);if(elapsed<0){invalidate();return false;}if(elapsed<INTERVAL)return false;}
        attempted=true;lastAttemptAt=now;
        try{var future=start.get();if(future==null)return false;pending=new Pending<>(generation,now,future);return true;}
        catch(RuntimeException unavailable){return false;}
    }
    public Optional<T> poll(long now){
        var current=pending;if(current==null)return Optional.empty();
        long age=elapsed(now,current.submittedAt);
        if(current.generation!=generation||age<0||age>EXPIRY){current.future.cancel(false);pending=null;return Optional.empty();}
        if(!current.future.isDone())return Optional.empty();
        pending=null;
        try{return Optional.ofNullable(current.future.getNow(null));}
        catch(CompletionException|CancellationException unavailable){return Optional.empty();}
    }
    private static long elapsed(long now,long before){try{return Math.subtractExact(now,before);}catch(ArithmeticException overflow){return -1;}}
}
