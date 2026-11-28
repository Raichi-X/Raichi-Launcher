package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import net.minecraft.ChatFormatting;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraft.world.level.Level;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** Only the local player's observed alive-to-dead transition is recorded. */
public final class DeathMemory {
    public static final class Entry {
        public String id=UUID.randomUUID().toString(),player="",server="",dimension="OVERWORLD",waypointId="";
        public double x,y,z;public long time;
    }
    private static String observed="";private static boolean alive,wasDead;private static Entry activeDeath;
    private DeathMemory(){}
    public static void normalize(ClientConfig c){
        if(c.deathRecords==null)c.deathRecords=new ArrayList<>();
        c.deathRecords.removeIf(e->e==null||e.id==null||!e.id.matches("[a-fA-F0-9-]{36}")||e.player==null||!e.player.matches("[a-fA-F0-9-]{36}")||e.server==null||e.server.isBlank()||e.server.length()>1024||e.dimension==null||e.dimension.isBlank()||e.dimension.length()>256||e.time<=0||!Double.isFinite(e.x)||!Double.isFinite(e.y)||!Double.isFinite(e.z)||Math.abs(e.x)>30_000_001||Math.abs(e.z)>30_000_001||Math.abs(e.y)>30_000_001);
        var ids=new java.util.HashSet<String>();c.deathRecords.removeIf(entry->!ids.add(entry.id)||entry.server.matches("(?s).*[\\x00-\\x1f\\x7f].*")||entry.dimension.matches("(?s).*[\\x00-\\x1f\\x7f].*"));
        while(c.deathRecords.size()>32)c.deathRecords.removeFirst();
        for(var e:c.deathRecords)if(e.waypointId==null||!e.waypointId.matches("[a-fA-F0-9-]{36}"))e.waypointId="";
    }
    private static String server(){return in.raichi.client.waypoint.WaypointManager.contextKey(Minecraft.getInstance());}
    private static String dimension(Minecraft mc){var key=mc.level.dimension();if(key.equals(Level.OVERWORLD))return "OVERWORLD";if(key.equals(Level.NETHER))return "NETHER";if(key.equals(Level.END))return "END";return "CUSTOM:"+key;}
    public static void tick(Minecraft mc){
        if(!RaichiClient.effectiveEnabled("death_info")||mc.player==null||mc.level==null){observed="";alive=false;wasDead=false;activeDeath=null;return;}
        if(server().equals("menu")){observed="";alive=false;wasDead=false;activeDeath=null;return;}
        String context=mc.player.getUUID()+"|"+server()+"|"+dimension(mc);boolean dead=mc.player.isDeadOrDying();
        if(!context.equals(observed)){observed=context;alive=!dead;wasDead=dead;activeDeath=null;return;}
        if(!dead){alive=true;activeDeath=null;}
        if(dead&&!wasDead&&alive){var entry=new Entry();entry.player=mc.player.getUUID().toString();entry.server=server();entry.dimension=dimension(mc);entry.x=mc.player.getX();entry.y=mc.player.getY();entry.z=mc.player.getZ();entry.time=System.currentTimeMillis();var c=RaichiClient.CONFIG;c.deathRecords.add(entry);normalize(c);activeDeath=c.deathRecords.contains(entry)?entry:null;c.save();if(activeDeath!=null&&c.deathChatMessage)mc.gui.getChat().addMessage(Component.literal("Death location · "+coordinates(entry)+" · "+entry.dimension).withStyle(ChatFormatting.GRAY));}
        wasDead=dead;
    }
    public static List<Entry> context(Minecraft mc){if(mc.player==null||mc.level==null)return List.of();String user=mc.player.getUUID().toString(),world=server();if(world.equals("menu"))return List.of();return RaichiClient.CONFIG.deathRecords.stream().filter(e->e.player.equals(user)&&e.server.equals(world)).toList();}
    public static Entry latest(Minecraft mc){var values=context(mc);return values.isEmpty()?null:values.getLast();}
    public static Entry currentDeath(Minecraft mc){return activeDeath!=null&&mc.player!=null&&mc.player.isDeadOrDying()&&context(mc).contains(activeDeath)?activeDeath:null;}
    public static boolean privateCoordinates(){return RaichiClient.CONFIG.streamerMode&&RaichiClient.CONFIG.hideCoordinatesInStreamer;}
    public static String coordinates(Entry entry){return privateCoordinates()?"Coordinates hidden":(long)Math.floor(entry.x)+"  "+(long)Math.floor(entry.y)+"  "+(long)Math.floor(entry.z);}
    public static String time(Entry entry){return DateTimeFormatter.ofPattern("MM-dd HH:mm").withZone(ZoneId.systemDefault()).format(Instant.ofEpochMilli(entry.time));}
    public static String addWaypoint(Minecraft mc,Entry entry){
        if(entry==null||!context(mc).contains(entry))return "Open the matching world with this player first";
        var c=RaichiClient.CONFIG;if(c.waypoints.stream().anyMatch(w->w!=null&&entry.waypointId.equals(w.id)))return "This death already has a waypoint";if(c.waypoints.size()>=256)return "The waypoint library is full";
        var waypoint=new ClientConfig.Waypoint();waypoint.name="Death · "+time(entry);waypoint.x=entry.x;waypoint.y=entry.y;waypoint.z=entry.z;waypoint.dimension=entry.dimension;waypoint.serverKey=entry.server;waypoint.argb=c.waypointArgb;c.waypoints.add(waypoint);entry.waypointId=waypoint.id;c.activeWaypointId=waypoint.id;c.modules.put("waypoints",true);c.touchModule("waypoints");c.save();return "Death waypoint saved";
    }
    public static void clearContext(Minecraft mc){var values=context(mc);RaichiClient.CONFIG.deathRecords.removeAll(values);RaichiClient.CONFIG.save();}
}
