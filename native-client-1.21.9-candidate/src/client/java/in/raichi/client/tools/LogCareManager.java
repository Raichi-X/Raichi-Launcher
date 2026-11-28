package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import java.nio.file.Path;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** One bounded worker. Automatic care only archives; permanent removal needs an explicit reviewed confirmation. */
public final class LogCareManager {
    private static final ScheduledExecutorService WORKER=Executors.newSingleThreadScheduledExecutor(r->{var thread=new Thread(r,"Raichi log care");thread.setDaemon(true);return thread;});
    private static final AtomicBoolean BUSY=new AtomicBoolean();
    private static volatile boolean closed,automaticAllowed;private static volatile LogRetentionPolicy.Settings automaticSettings;
    private static volatile LogRetentionStore.Review review;private static volatile LogRetentionStore.Recovery recovery;
    private static volatile String status="Recovery has not been reviewed this session.";
    private static LogRetentionStore store;private static Path game;private static long nextAutomatic;
    private LogCareManager(){ }
    public static LogRetentionPolicy.Settings settings(){var c=RaichiClient.CONFIG;return new LogRetentionPolicy.Settings(c.logCareAge,c.logCareUnit,c.logCareMinimum,c.logCareNotify);}
    public static boolean busy(){return BUSY.get();}public static String status(){return status;}
    public static LogRetentionStore.Review review(){return review;}public static LogRetentionStore.Recovery recovery(){return recovery;}
    private static void prepare(Minecraft mc){Path path=mc.gameDirectory.toPath().toAbsolutePath().normalize();if(store==null||!path.equals(game)){if(store!=null)store.close();store=new LogRetentionStore(path);game=path;review=null;recovery=null;}}
    private static String error(Throwable error){if(error instanceof java.nio.file.FileSystemException)return "These recovery files changed or are in use. Refresh Recovery before trying again.";return error instanceof java.io.IOException&&error.getMessage()!=null?error.getMessage():"This archive is unavailable, linked or changing. No unsafe file operation was attempted.";}
    private static void finish(Minecraft mc,Runnable refresh){mc.execute(()->{BUSY.set(false);if(!closed)refresh.run();});}
    public static void review(Minecraft mc,Runnable refresh){
        if(closed||!BUSY.compareAndSet(false,true))return;prepare(mc);var selected=settings();status="Reviewing closed archived logs…";
        WORKER.execute(()->{try{review=store.review(selected,System.currentTimeMillis());status=review.status();}catch(Throwable error){review=null;status=error(error);}finally{finish(mc,refresh);}});
    }
    public static boolean canArchive(){var r=review;return !busy()&&r!=null&&!r.entries().isEmpty()&&r.settings().equals(settings())&&System.currentTimeMillis()>=r.reviewedAt()+LogRetentionPolicy.SETTLE_MILLIS&&System.currentTimeMillis()-r.reviewedAt()<=LogRetentionPolicy.REVIEW_LIFETIME;}
    public static void archive(Minecraft mc,Runnable refresh){
        if(closed||!canArchive()||!BUSY.compareAndSet(false,true))return;prepare(mc);var selected=settings();var selectedReview=review;status="Moving reviewed archives into recovery…";
        WORKER.execute(()->{try{var result=store.archive(selectedReview.token(),selected,System.currentTimeMillis());review=null;recovery=store.recovery();status=result.status();notify(mc,result,selected);}catch(Throwable error){review=null;status=error(error);}finally{finish(mc,refresh);}});
    }
    public static void reviewRecovery(Minecraft mc,Runnable refresh){
        if(closed||!BUSY.compareAndSet(false,true))return;prepare(mc);status="Reviewing game-local recovery…";
        WORKER.execute(()->{try{recovery=store.recovery();status=recovery.status();}catch(Throwable error){recovery=null;status=error(error);}finally{finish(mc,refresh);}});
    }
    public static void restore(Minecraft mc,String name,Runnable refresh){
        if(closed||recovery==null||!BUSY.compareAndSet(false,true))return;prepare(mc);var selected=settings();status="Restoring the selected archive…";
        WORKER.execute(()->{try{var result=store.restore(name);review=null;recovery=store.recovery();status=result.status();notify(mc,result,selected);}catch(Throwable error){status=error(error);}finally{finish(mc,refresh);}});
    }
    public static void reviewRemoval(Minecraft mc,String name,java.util.function.Consumer<LogRetentionStore.RemovalReview> confirm,Runnable refresh){
        if(closed||recovery==null||!BUSY.compareAndSet(false,true))return;prepare(mc);status="Verifying the selected recovery archive…";
        WORKER.execute(()->{try{var reviewed=store.reviewRemoval(name,System.currentTimeMillis());mc.execute(()->{BUSY.set(false);if(!closed)confirm.accept(reviewed);});}catch(Throwable error){status=error(error);finish(mc,refresh);}});
    }
    public static void cancelRemoval(String ticket){if(!closed)WORKER.execute(()->{try{store.removeRecovery(ticket,false,System.currentTimeMillis());}catch(java.io.IOException ignored){}});}
    public static void completeRemoval(Minecraft mc,String ticket,boolean confirmed,Runnable refresh){
        if(closed||!BUSY.compareAndSet(false,true))return;status=confirmed?"Removing the confirmed recovery archive…":"Keeping your recovery archive…";
        WORKER.execute(()->{try{var result=store.removeRecovery(ticket,confirmed,System.currentTimeMillis());if(confirmed){review=null;recovery=store.recovery();}status=result.status();}catch(Throwable error){status=error(error);}finally{finish(mc,refresh);}});
    }
    private static void notify(Minecraft mc,LogRetentionStore.Outcome result,LogRetentionPolicy.Settings selected){if(selected.notifyChanges()&&result.moved()>0)mc.execute(()->{if(!closed&&mc.gui!=null)mc.gui.setOverlayMessage(Component.literal(result.status()),false);});}
    public static void tick(Minecraft mc){
        if(closed)return;automaticAllowed=RaichiClient.effectiveEnabled("log_care");automaticSettings=settings();
        if(!automaticAllowed){nextAutomatic=0;return;}long now=System.nanoTime();if(nextAutomatic==0){nextAutomatic=now+TimeUnit.SECONDS.toNanos(30);return;}
        if(now<nextAutomatic||!BUSY.compareAndSet(false,true))return;nextAutomatic=now+TimeUnit.HOURS.toNanos(1);prepare(mc);var selected=automaticSettings;status="Automatic archive review…";
        WORKER.execute(()->{try{var candidate=store.review(selected,System.currentTimeMillis());review=candidate;status=candidate.status();if(candidate.entries().isEmpty()){finish(mc,()->{});return;}
            WORKER.schedule(()->{try{if(closed||!automaticAllowed||!selected.equals(automaticSettings)){status="Automatic log care stopped before moving files.";review=null;return;}var result=store.archive(candidate.token(),selected,System.currentTimeMillis());review=null;recovery=null;status=result.status();notify(mc,result,selected);}catch(Throwable error){review=null;status=error(error);}finally{finish(mc,()->{});}},LogRetentionPolicy.SETTLE_MILLIS+200,TimeUnit.MILLISECONDS);
        }catch(Throwable error){review=null;status=error(error);finish(mc,()->{});}});
    }
    public static void close(){closed=true;automaticAllowed=false;if(store!=null)store.close();WORKER.shutdownNow();review=null;recovery=null;BUSY.set(false);}
}
