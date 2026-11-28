package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import in.raichi.client.hud.NamePrivacy;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Player;
import java.util.*;

/** Loaded, visible same-scoreboard-team players only. No remote-position service or scan. */
public final class NearbyTeam {
    public record Row(Component name,double distance,String direction,int color) { }
    private static final class Snapshot {java.lang.ref.WeakReference<Object> player=new java.lang.ref.WeakReference<>(null),level=new java.lang.ref.WeakReference<>(null),team=new java.lang.ref.WeakReference<>(null),config=new java.lang.ref.WeakReference<>(null);int signature;long at;List<Row> rows=List.of();void clear(){player.clear();level.clear();team.clear();config.clear();rows=List.of();}}
    private static final Snapshot SNAPSHOT=new Snapshot();
    private NearbyTeam(){ }
    public static boolean matches(Minecraft mc,Player player){
        if(mc.player==null||mc.level==null||player==mc.player||player.isRemoved()||!player.isAlive()||player.isSpectator()||player.isInvisibleTo(mc.player)||mc.player.getTeam()==null||player.getTeam()!=mc.player.getTeam())return false;
        if(player.distanceToSqr(mc.player)>RaichiClient.CONFIG.teamViewDistance*RaichiClient.CONFIG.teamViewDistance)return false;
        var from=mc.player.getEyePosition();var to=player.getEyePosition();int steps=Math.max(1,(int)Math.ceil(from.distanceTo(to)/8));
        for(int i=0;i<=steps;i++){var point=from.lerp(to,(double)i/steps);if(!mc.level.hasChunk(((int)Math.floor(point.x))>>4,((int)Math.floor(point.z))>>4))return false;}
        return mc.player.hasLineOfSight(player);
    }
    public static List<Row> rows(){
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(!RaichiClient.effectiveEnabled("team_view")||mc.player==null||mc.level==null||mc.player.getTeam()==null||c.cleanCapture||c.streamerMode&&c.hideCoordinatesInStreamer){SNAPSHOT.clear();return List.of();}
        long now=System.nanoTime();int signature=Objects.hash(c.teamViewDistance,c.teamViewLimit,c.teamViewOverrideColor,c.teamViewArgb,c.streamerMode,c.hideCoordinatesInStreamer,RaichiClient.effectiveEnabled("name_privacy"),c.privacyNametags,c.privacyOthers);
        if(SNAPSHOT.player.get()==mc.player&&SNAPSHOT.level.get()==mc.level&&SNAPSHOT.team.get()==mc.player.getTeam()&&SNAPSHOT.config.get()==c&&SNAPSHOT.signature==signature&&now-SNAPSHOT.at>=0&&now-SNAPSHOT.at<100_000_000L)return SNAPSHOT.rows;
        var candidates=new ArrayList<Player>();int scanned=0;
        for(var player:mc.level.players()){if(++scanned>256)break;if(player!=mc.player&&player.getTeam()==mc.player.getTeam()&&player.distanceToSqr(mc.player)<=c.teamViewDistance*c.teamViewDistance)candidates.add(player);}
        candidates.sort(Comparator.comparingDouble(p->p.distanceToSqr(mc.player)));
        var result=new ArrayList<Row>();int tested=0;
        for(var player:candidates){if(++tested>32||result.size()>=c.teamViewLimit)break;if(!matches(mc,player))continue;
            Component label=c.streamerMode?Component.literal("Teammate"):NamePrivacy.label(player.getDisplayName(),false,false);
            int color=c.teamViewOverrideColor?c.teamViewArgb:0xFF000000|player.getTeamColor();
            double dx=player.getX()-mc.player.getX(),dz=player.getZ()-mc.player.getZ();
            String direction=TeamViewPolicy.direction(dx,dz);
            result.add(new Row(label.copy(),Math.sqrt(player.distanceToSqr(mc.player)),direction,color));
        }
        SNAPSHOT.player=new java.lang.ref.WeakReference<>(mc.player);SNAPSHOT.level=new java.lang.ref.WeakReference<>(mc.level);SNAPSHOT.team=new java.lang.ref.WeakReference<>(mc.player.getTeam());SNAPSHOT.config=new java.lang.ref.WeakReference<>(c);SNAPSHOT.signature=signature;SNAPSHOT.at=now;SNAPSHOT.rows=List.copyOf(result);return SNAPSHOT.rows;
    }
    public static List<String> lines(){var rows=rows();if(rows.isEmpty())return List.of();return rows.stream().map(row->row.name().getString()+" · "+Math.round(row.distance())+" m").toList();}
}
