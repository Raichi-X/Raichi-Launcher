package in.raichi.client.waypoint;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import net.minecraft.client.Minecraft;
import net.minecraft.world.level.Level;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Per-world/server waypoint storage and compact HUD calculations. */
public final class WaypointManager {
    public ClientConfig.Waypoint addCurrent(Minecraft mc, String requestedName) {
        if (mc.player == null || mc.level == null) return null;
        if(contextKey(mc).equals("menu"))return null;
        if(RaichiClient.CONFIG.waypoints.size()>=256)return null;
        ClientConfig.Waypoint w = new ClientConfig.Waypoint();
        String name = requestedName == null ? "" : requestedName.trim();
        if (name.isBlank()) name = "Waypoint " + (RaichiClient.CONFIG.waypoints.size() + 1);
        if (name.length() > 32) name = name.substring(0, 32);
        w.name = name;
        w.x = mc.player.getX();
        w.y = mc.player.getY();
        w.z = mc.player.getZ();
        w.dimension = currentDimension(mc);
        w.serverKey = safeServerKey();
        w.argb = RaichiClient.CONFIG.waypointArgb;
        RaichiClient.CONFIG.waypoints.add(w);
        RaichiClient.CONFIG.activeWaypointId = w.id;
        RaichiClient.CONFIG.modules.put("waypoints", true);
        RaichiClient.CONFIG.touchModule("waypoints");
        RaichiClient.CONFIG.save();
        return w;
    }

    public List<ClientConfig.Waypoint> editableContext(Minecraft mc){
        String server=safeServerKey(),dimension=currentDimension(mc);
        return RaichiClient.CONFIG.waypoints.stream().filter(java.util.Objects::nonNull).filter(w->normalize(w.serverKey).equals(normalize(server))).filter(w->normalize(w.dimension).equals(normalize(dimension))).toList();
    }
    /** Older world-name/host-only waypoints require an explicit copy into the precise context. */
    public List<ClientConfig.Waypoint> legacyContext(Minecraft mc){
        String target=safeServerKey();if(!target.startsWith("singleplayer-folder:")&&!target.startsWith("server:"))return List.of();
        String legacy=RaichiClient.SMART.legacyServerKey(),dimension=currentDimension(mc);
        var existing=RaichiClient.CONFIG.waypoints.stream().filter(java.util.Objects::nonNull).filter(w->target.equals(w.serverKey)).map(w->w.legacySourceId).filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet());
        return RaichiClient.CONFIG.waypoints.stream().filter(java.util.Objects::nonNull)
            .filter(w->normalize(w.dimension).equals(normalize(dimension)))
            .filter(w->normalize(w.serverKey).equals(normalize(legacy))||target.startsWith("singleplayer-folder:")&&normalize(w.serverKey).equals("singleplayer"))
            .filter(w->w.id!=null&&!existing.contains(w.serverKey+"/"+w.id)).toList();
    }
    public int importLegacyContext(Minecraft mc){
        int count=0;String target=safeServerKey();
        for(var source:legacyContext(mc)){
            if(RaichiClient.CONFIG.waypoints.size()>=256)break;
            var copy=new ClientConfig.Waypoint();copy.name=source.name;copy.x=source.x;copy.y=source.y;copy.z=source.z;
            copy.dimension=source.dimension;copy.serverKey=target;copy.argb=source.argb;copy.enabled=source.enabled;
            copy.legacySourceId=source.serverKey+"/"+source.id;
            RaichiClient.CONFIG.waypoints.add(copy);count++;
        }
        if(count>0)RaichiClient.CONFIG.save();return count;
    }
    public List<ClientConfig.Waypoint> currentContext(Minecraft mc) {
        String server = safeServerKey();
        if(server.equals("menu"))return List.of();
        String dimension = currentDimension(mc);
        return RaichiClient.CONFIG.waypoints.stream()
            .filter(w -> w != null && w.enabled)
            .filter(w -> normalize(w.serverKey).equals(normalize(server)))
            .filter(w -> normalize(w.dimension).equals(normalize(dimension)))
            .toList();
    }

    public ClientConfig.Waypoint active(Minecraft mc) {
        List<ClientConfig.Waypoint> list = currentContext(mc);
        if (list.isEmpty()) return null;
        for (ClientConfig.Waypoint w : list) {
            if (w.id != null && w.id.equals(RaichiClient.CONFIG.activeWaypointId)) return w;
        }
        ClientConfig.Waypoint first = list.get(0);
        return first;
    }

    public ClientConfig.Waypoint next(Minecraft mc) {
        List<ClientConfig.Waypoint> list = currentContext(mc);
        if (list.isEmpty()) return null;
        ClientConfig.Waypoint current = active(mc);
        int index = current == null ? -1 : list.indexOf(current);
        ClientConfig.Waypoint next = list.get((index + 1 + list.size()) % list.size());
        RaichiClient.CONFIG.activeWaypointId = next.id;
        RaichiClient.CONFIG.save();
        return next;
    }

    public boolean deleteActive(Minecraft mc) {
        ClientConfig.Waypoint active = active(mc);
        if (active == null) return false;
        boolean removed = RaichiClient.CONFIG.waypoints.removeIf(w -> w != null && active.id.equals(w.id));
        RaichiClient.CONFIG.activeWaypointId = "";
        ClientConfig.Waypoint next = active(mc);
        if (next != null) RaichiClient.CONFIG.activeWaypointId = next.id;
        RaichiClient.CONFIG.save();
        return removed;
    }

    public List<String> hudLines(Minecraft mc, boolean editor) {
        if (mc.player == null || mc.level == null) return editor ? List.of("WP Home · 128m · NE", "120  64  -240") : List.of();
        ClientConfig.Waypoint w = active(mc);
        if (w == null) return editor ? List.of("WP Home · 128m · NE", "120  64  -240") : List.of();
        double dx = w.x - mc.player.getX();
        double dy = w.y - mc.player.getY();
        double dz = w.z - mc.player.getZ();
        double distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
        StringBuilder first = new StringBuilder("WP ").append(w.name).append(" · ").append(Math.round(distance)).append("m");
        if (RaichiClient.CONFIG.waypointShowDirection) first.append(" · ").append(direction(dx, dz));
        boolean hideCoordinates = RaichiClient.CONFIG.streamerMode && RaichiClient.CONFIG.hideCoordinatesInStreamer && !editor;
        if (!RaichiClient.CONFIG.waypointShowCoordinates || hideCoordinates) return List.of(first.toString());
        return List.of(first.toString(), String.format(Locale.ROOT, "%d  %d  %d", in.raichi.client.hud.HudValues.blockCoordinate(w.x), in.raichi.client.hud.HudValues.blockCoordinate(w.y), in.raichi.client.hud.HudValues.blockCoordinate(w.z)));
    }

    public String summary(Minecraft mc) {
        ClientConfig.Waypoint w = active(mc);
        if (w == null) return "No waypoint in this world/dimension";
        return w.name + " · " + currentContext(mc).size() + " waypoint(s) here";
    }

    private static String direction(double dx, double dz) {
        if (Math.abs(dx) < 1 && Math.abs(dz) < 1) return "HERE";
        double degrees = Math.toDegrees(Math.atan2(-dx, dz));
        degrees = (degrees + 360.0) % 360.0;
        int idx = (int) Math.round(degrees / 45.0) % 8;
        return new String[]{"S", "SW", "W", "NW", "N", "NE", "E", "SE"}[idx];
    }

    private static String currentDimension(Minecraft mc) {
        if (mc.level == null) return "OVERWORLD";
        var key = mc.level.dimension();
        if (key == Level.NETHER || key.equals(Level.NETHER)) return "NETHER";
        if (key == Level.END || key.equals(Level.END)) return "END";
        if(key.equals(Level.OVERWORLD))return "OVERWORLD";
        return "CUSTOM:"+key.toString();
    }

    public static String serverContext(String address){
        if(address==null||address.isBlank()||address.length()>512||!net.minecraft.client.multiplayer.resolver.ServerAddress.isValidAddress(address))return "menu";
        var parsed=net.minecraft.client.multiplayer.resolver.ServerAddress.parseString(address);String host=parsed.getHost().toLowerCase(Locale.ROOT);if(host.isBlank())return "menu";
        return "server:"+(host.contains(":")?"["+host+"]":host)+":"+parsed.getPort();
    }
    public static String contextKey(Minecraft mc){
        if(mc.getConnection()==null)return "menu";
        if(mc.hasSingleplayerServer()){String key=RaichiClient.SMART.currentServerKey();return key!=null&&key.startsWith("singleplayer-folder:")?key:"menu";}
        var info=mc.getCurrentServer();return info==null?"menu":serverContext(info.ip);
    }
    private static String safeServerKey(){return contextKey(Minecraft.getInstance());}

    private static String normalize(String value) { return value == null ? "" : value.trim().toLowerCase(Locale.ROOT); }
}
