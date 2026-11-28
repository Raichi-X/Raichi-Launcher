package in.raichi.client.sync;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.Executors;

/** Local status snapshots only: coalesce pending updates and keep disk IO off game ticks. */
public final class AsyncStateWriter {
    private static final Gson JSON=new GsonBuilder().setPrettyPrinting().create();
    private static final Map<Path,Map<String,Object>> PENDING=new LinkedHashMap<>();
    private static final java.util.concurrent.ExecutorService WORKER=Executors.newSingleThreadExecutor(task->{
        Thread thread=new Thread(task,"Raichi local status writer");thread.setDaemon(true);return thread;
    });
    private static boolean scheduled;
    private AsyncStateWriter(){}
    public static void submit(Path path,Map<String,Object> snapshot){
        // Callers capture game values on the game thread; the worker only sees detached data.
        synchronized(PENDING){
            PENDING.put(path,new LinkedHashMap<>(snapshot));
            if(!scheduled){scheduled=true;WORKER.execute(AsyncStateWriter::drain);}
        }
    }
    private static void drain(){
        while(true){
            Path path;Map<String,Object> snapshot;
            synchronized(PENDING){
                if(PENDING.isEmpty()){scheduled=false;return;}
                var next=PENDING.entrySet().iterator();var entry=next.next();
                path=entry.getKey();snapshot=entry.getValue();next.remove();
            }
            try{
                Files.createDirectories(path.getParent());
                Path temp=path.resolveSibling(path.getFileName()+".pending");
                Files.writeString(temp,JSON.toJson(snapshot));
                try{Files.move(temp,path,StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);}
                catch(AtomicMoveNotSupportedException ignored){Files.move(temp,path,StandardCopyOption.REPLACE_EXISTING);}
            }catch(Exception error){org.slf4j.LoggerFactory.getLogger("RaichiClient").debug("Local status write unavailable: {}",error.toString());}
        }
    }
}
