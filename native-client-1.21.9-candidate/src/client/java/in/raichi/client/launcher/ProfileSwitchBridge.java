package in.raichi.client.launcher;

import com.google.gson.*;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Non-secret, process-scoped launcher handshake. Never changes version inside a running JVM. */
public final class ProfileSwitchBridge {
    public record Entry(String id,String name,String version,String loader,boolean client) { }
    public record View(boolean available,String current,List<Entry> profiles,int total,String message) { }
    private static volatile View view=new View(false,"",List.of(),0,"Open Minecraft through Raichi to use saved launcher profiles here.");
    private static final ExecutorService IO=Executors.newSingleThreadExecutor(r->{var t=new Thread(r,"Raichi profile switch");t.setDaemon(true);return t;});
    private static final AtomicBoolean WORKING=new AtomicBoolean();
    private static long pollAt;
    private static volatile Intent intent;
    private static volatile String status="";
    private static volatile boolean readyToSave;
    private static net.minecraft.client.server.IntegratedServer savingServer;
    private static long saveAt;
    private static final class Intent {
        final String id=UUID.randomUUID().toString(),target;final long created=System.currentTimeMillis();
        String ticket="",phase="prepare";boolean sent;volatile boolean canceled;
        Intent(String target){this.target=target;}
    }
    private ProfileSwitchBridge() { }
    public static View view(){return view;}
    public static String status(){return status;}
    static boolean switching(){return intent!=null||readyToSave||savingServer!=null;}
    public static boolean busy(){return switching()||LauncherWorldCreation.busy();}
    public static void refresh(){pollAt=0;}
    public static void begin(String target){if(busy())return;if(!view.available()||view.profiles().stream().noneMatch(p->p.id().equals(target))||target.equals(view.current())){status="Choose an available launcher profile.";return;}intent=new Intent(target);status="Checking the selected profile with your launcher…";pollAt=0;}
    public static void cancel(){var current=intent;if(current!=null){current.canceled=true;current.sent=false;status="Canceling the switch · your current game stays open";pollAt=0;}}
    public static void tick(Minecraft mc){
        LauncherWorldCreation.tick(mc);
        EffectiveSkinExport.tick(mc);
        if(readyToSave){
            readyToSave=false;savingServer=mc.getSingleplayerServer();saveAt=System.currentTimeMillis();
            in.raichi.client.tools.RecoveryCoordinator.stop();
            mc.disconnectFromWorld(Component.literal("Saving before switching launcher profiles"));
            if(savingServer==null||savingServer.isStopped()){savingServer=null;mc.stop();return;}
        }
        if(savingServer!=null){if(savingServer.isStopped()){savingServer=null;mc.stop();}else if(System.currentTimeMillis()-saveAt>150000){status="Minecraft is still saving. The next profile will wait; your current process was kept.";}return;}
        long now=System.nanoTime();if(now<pollAt||!WORKING.compareAndSet(false,true))return;pollAt=now+750_000_000L;
        // An ordinary game started outside Raichi has no bridge and no background file polling.
        String location=System.getProperty("raichi.launcherBridge","");if(location.isBlank()){WORKING.set(false);pollAt=Long.MAX_VALUE;return;}
        IO.execute(()->{try{poll(mc,Path.of(location));}catch(Exception error){view=new View(false,"",List.of(),0,"Launcher connection unavailable. Keep Raichi open, then refresh.");var pending=intent;if(pending!=null){status="The switch could not connect. Your current game stays open.";pending.canceled=true;pending.sent=false;if(System.currentTimeMillis()-pending.created>205000)intent=null;}}finally{WORKING.set(false);}});
    }
    private static JsonObject read(Path file)throws Exception{
        for(Path p=file;p!=null;p=p.getParent())if(Files.isSymbolicLink(p))throw new IllegalStateException("Linked bridge path");
        if(!Files.exists(file,LinkOption.NOFOLLOW_LINKS))throw new NoSuchFileException(file.toString());
        if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||Files.size(file)>262144)throw new IllegalStateException("Invalid bridge file");
        byte[] bytes=Files.readAllBytes(file);if(bytes.length>262144)throw new IllegalStateException("Oversized bridge file");return JsonParser.parseString(new String(bytes,StandardCharsets.UTF_8)).getAsJsonObject();
    }
    private static String text(JsonObject o,String key,int limit){var value=o.get(key);if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isString())throw new IllegalStateException("Missing bridge field");var text=value.getAsString();if(text.length()>limit||text.chars().anyMatch(c->c<32))throw new IllegalStateException("Invalid bridge text");return text;}
    private static boolean fresh(JsonObject o,long now){long updated=o.get("updated").getAsLong(),expires=o.get("expires").getAsLong();return updated<=now+5000&&now-updated<=15000&&expires>=now&&expires<=now+30000;}
    private static void write(Path context,JsonObject contract,Intent current,String phase)throws Exception{
        var o=new JsonObject();o.addProperty("protocol",1);o.addProperty("sessionId",text(contract,"sessionId",80));o.addProperty("nonce",text(contract,"nonce",64));o.addProperty("requestId",current.id);o.addProperty("target",current.target);o.addProperty("ticket",current.ticket);o.addProperty("phase",phase);o.addProperty("created",System.currentTimeMillis());
        var folder=context.getParent();var temp=folder.resolve(UUID.randomUUID()+".pending");var destination=folder.resolve(phase.equals("cancel")?"cancel.json":"request.json");
        if(Files.exists(destination,LinkOption.NOFOLLOW_LINKS))throw new IllegalStateException("Previous switch request is still pending");
        Files.writeString(temp,o.toString(),StandardCharsets.UTF_8,StandardOpenOption.CREATE_NEW);
        try{Files.move(temp,destination,StandardCopyOption.ATOMIC_MOVE);}finally{Files.deleteIfExists(temp);}
    }
    private static void poll(Minecraft mc,Path file)throws Exception{
        if(!file.isAbsolute()||!file.getFileName().toString().equals("context.json")||file.getParent()==null||file.getParent().getParent()==null||!file.getParent().getParent().getFileName().toString().equals("profile-handoff"))throw new IllegalStateException("Unexpected bridge path");
        var contract=read(file);long now=System.currentTimeMillis();if(contract.get("protocol").getAsInt()!=1||contract.get("pid").getAsLong()!=ProcessHandle.current().pid()||!contract.get("active").getAsBoolean()||!fresh(contract,now))throw new IllegalStateException("Stale launcher context");
        String session=text(contract,"sessionId",80),nonce=text(contract,"nonce",64),currentId=text(contract,"currentProfileId",80);if(!nonce.matches("[a-f0-9]{64}"))throw new IllegalStateException("Invalid session nonce");
        List<Entry> profiles=new ArrayList<>();var rows=contract.getAsJsonArray("profiles");if(rows.size()>512)throw new IllegalStateException("Oversized profile list");for(var row:rows){var p=row.getAsJsonObject();profiles.add(new Entry(text(p,"id",80),text(p,"name",96),text(p,"version",80),text(p,"loader",40),p.get("client").getAsBoolean()));}
        var next=new View(true,currentId,List.copyOf(profiles),contract.get("totalProfiles").getAsInt(),"HUD layouts switch instantly. Game versions and mod setups require saving and restarting.");if(!next.equals(view))view=next;
        EffectiveSkinExport.connect(file,contract);
        LauncherWorldCreation.offer(mc,file,contract);
        var current=intent;if(current==null)return;
        if(current.canceled){if(!current.sent){write(file,contract,current,"cancel");current.sent=true;}else{JsonObject response;try{response=read(file.getParent().resolve("response.json"));}catch(NoSuchFileException missing){return;}if(text(response,"requestId",80).equals(current.id)&&text(response,"sessionId",80).equals(session)&&text(response,"state",30).equals("canceled")&&text(response,"nonce",64).equals(nonce)&&fresh(response,now)){status="Profile switch canceled · current game kept";if(intent==current)intent=null;}}return;}
        if(now-current.created>60000){current.canceled=true;current.sent=false;status="The launcher took too long. Keeping your current game open.";return;}
        if(!current.sent){write(file,contract,current,current.phase);current.sent=true;return;}
        JsonObject response;try{response=read(file.getParent().resolve("response.json"));}catch(NoSuchFileException missing){return;}
        if(!text(response,"requestId",80).equals(current.id)||!text(response,"sessionId",80).equals(session)||!text(response,"nonce",64).equals(nonce)||!fresh(response,now)||intent!=current||current.canceled)return;
        String state=text(response,"state",30);if(state.equals("error")||state.equals("canceled")){status=text(response,"message",500);intent=null;return;}
        if(state.equals("ready")&&current.phase.equals("prepare")){current.ticket=text(response,"ticket",64);if(!current.ticket.matches("[a-f0-9]{64}"))throw new IllegalStateException("Invalid switch ticket");current.phase="commit";current.sent=false;status="Preparing to save and restart Minecraft…";}
        else if(state.equals("committed")&&current.phase.equals("commit")&&text(response,"ticket",64).equals(current.ticket)){
            mc.execute(()->{if(intent!=current||current.canceled)return;status="Saving your world before switching…";intent=null;readyToSave=true;});
        }
    }
}
