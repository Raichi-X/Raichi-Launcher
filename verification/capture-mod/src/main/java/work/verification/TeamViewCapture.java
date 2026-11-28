package work.verification;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.NearbyTeam;
import in.raichi.client.ui.ModuleSettingsScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.RemotePlayer;
import net.minecraft.world.scores.PlayerTeam;
import net.minecraft.network.chat.Component;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.core.BlockPos;
import com.mojang.authlib.GameProfile;
import java.nio.file.Files;
import java.util.UUID;
import java.util.function.BiConsumer;
/** Client-loaded fake profiles/team exist only inside the marked generated world. */
final class TeamViewCapture {
    private int stage,ticks;private boolean saved,enabled,streamer,hide,privacy,privacyOthers,privacyTags,clean;private float yaw,pitch;private double range;private int limit;
    private RemotePlayer teammate,other;private PlayerTeam team,oldTeam;private String ownName;private BlockPos obstacle;private net.minecraft.world.level.block.state.BlockState original;
    private final java.util.Map<BlockPos,net.minecraft.world.level.block.state.BlockState> corridor=new java.util.LinkedHashMap<>();
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>400)throw new AssertionError("Team view phase timeout "+stage);var c=RaichiClient.CONFIG;
        if(teammate!=null){teammate.setNoGravity(true);teammate.setDeltaMovement(net.minecraft.world.phys.Vec3.ZERO);teammate.setPos(mc.player.getX(),mc.player.getY(),mc.player.getZ()+5);}
        if(other!=null){other.setNoGravity(true);other.setDeltaMovement(net.minecraft.world.phys.Vec3.ZERO);other.setPos(mc.player.getX()+2,mc.player.getY(),mc.player.getZ()+5);}
        switch(stage){
            case 0->{
                check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.hasSingleplayerServer()&&mc.player!=null,"Team view fixture runs only in the marked generated world");
                enabled=c.enabled("team_view");streamer=c.streamerMode;hide=c.hideCoordinatesInStreamer;privacy=c.enabled("name_privacy");privacyOthers=c.privacyOthers;privacyTags=c.privacyNametags;clean=c.cleanCapture;range=c.teamViewDistance;limit=c.teamViewLimit;yaw=mc.player.getYRot();pitch=mc.player.getXRot();saved=true;
                mc.setScreen(ModuleSettingsScreen.forModule(null,"team_view"));stage=1;ticks=0;
            }
            case 1->{
                if(ticks<22)return false;NativeUiActions.press(mc,"Enabled");check.accept(c.enabled("team_view"),"Native Nearby Team module enables independently");
                check.accept(NativeUiActions.hasButton(mc,"General")&&NativeUiActions.hasButton(mc,"Appearance")&&NativeUiActions.hasButton(mc,"Layout"),"Nearby Team has the original independent behavior, appearance and layout tabs");
                capture.accept("team-view-settings.png",()->{
                    mc.setScreen(null);c.streamerMode=false;c.cleanCapture=false;c.teamViewDistance=32;c.teamViewLimit=5;c.modules.put("name_privacy",false);mc.player.setYRot(0);mc.player.setXRot(0);
                    var base=mc.player.blockPosition();for(var position:BlockPos.betweenClosed(base.offset(-1,0,-1),base.offset(3,3,6))){var fixed=position.immutable();corridor.put(fixed,mc.level.getBlockState(fixed));mc.level.setBlock(fixed,Blocks.AIR.defaultBlockState(),3);}
                    var scoreboard=mc.level.getScoreboard();ownName=mc.player.getScoreboardName();oldTeam=scoreboard.getPlayerTeam(ownName);team=scoreboard.addPlayerTeam("raichi_capture_"+UUID.randomUUID().toString().substring(0,8));team.setPlayerPrefix(Component.literal("[R] ").withStyle(net.minecraft.ChatFormatting.BOLD));scoreboard.addPlayerToTeam(ownName,team);
                    teammate=new RemotePlayer(mc.level,new GameProfile(UUID.randomUUID(),"RaichiTeamFixture"));teammate.setPos(mc.player.getX(),mc.player.getY(),mc.player.getZ()+5);mc.level.addEntity(teammate);scoreboard.addPlayerToTeam(teammate.getScoreboardName(),team);
                    other=new RemotePlayer(mc.level,new GameProfile(UUID.randomUUID(),"RaichiOtherFixture"));other.setPos(mc.player.getX()+2,mc.player.getY(),mc.player.getZ()+5);mc.level.addEntity(other);stage=2;ticks=0;
                });
            }
            case 2->{
                if(ticks<20)return false;var rows=NearbyTeam.rows();
                check.accept(rows.size()==1&&rows.getFirst().name().getString().contains("RaichiTeamFixture")&&!rows.getFirst().name().getString().contains("Other"),"Actual loaded scoreboard team includes exactly the visible ally and excludes a visible non-teammate · rows="+rows+" · lineOfSight="+mc.player.hasLineOfSight(teammate));
                check.accept(rows.getFirst().name().getString().contains("[R]")&&rows.getFirst().direction().equals("S")&&Math.abs(rows.getFirst().distance()-5)<.25,"Original native team prefix and observed distance/direction are retained");
                capture.accept("team-view-live-hud.png",()->{var midpoint=mc.player.getEyePosition().lerp(teammate.getEyePosition(),.5);obstacle=BlockPos.containing(midpoint);original=mc.level.getBlockState(obstacle);mc.level.setBlock(obstacle,Blocks.STONE.defaultBlockState(),3);stage=3;ticks=0;});
            }
            case 3->{
                if(ticks<12)return false;check.accept(NearbyTeam.rows().isEmpty(),"Actual block occlusion removes the teammate from the observed HUD snapshot");
                mc.level.setBlock(obstacle,original,3);obstacle=null;c.streamerMode=true;c.hideCoordinatesInStreamer=true;check.accept(NearbyTeam.rows().isEmpty(),"Streamer coordinate privacy immediately suppresses relative team positions");c.hideCoordinatesInStreamer=false;stage=4;ticks=0;
            }
            case 4->{
                if(ticks<12)return false;check.accept(NearbyTeam.rows().size()==1&&NearbyTeam.rows().getFirst().name().getString().equals("Teammate"),"Streamer mode keeps an anonymous visible team label when relative positions are explicitly allowed");
                c.streamerMode=false;c.modules.put("name_privacy",true);c.privacyOthers=true;c.privacyNametags=true;
                check.accept(NearbyTeam.rows().getFirst().name().getString().equals("Player"),"Existing native name privacy applies immediately to team names");
                c.cleanCapture=true;check.accept(NearbyTeam.rows().isEmpty(),"Clean capture hides team observations");c.cleanCapture=false;c.modules.put("team_view",false);check.accept(NearbyTeam.rows().isEmpty(),"Disabled team view emits no cached positions");
                restore(mc);Files.writeString(mc.gameDirectory.toPath().resolve("team-view-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual native module pointer/tabs, loaded generated client players and scoreboard team membership, original prefix/distance/direction, opaque block occlusion, immediate privacy/clean-capture/disabled gates. No real remote-player service or unloaded-position claim.\"}");return true;
            }
            default->throw new AssertionError("Unknown team phase");
        }return false;
    }
    void restore(Minecraft mc){if(!saved)return;saved=false;var c=RaichiClient.CONFIG;c.modules.put("team_view",enabled);c.modules.put("name_privacy",privacy);c.streamerMode=streamer;c.hideCoordinatesInStreamer=hide;c.privacyOthers=privacyOthers;c.privacyNametags=privacyTags;c.cleanCapture=clean;c.teamViewDistance=range;c.teamViewLimit=limit;
        if(mc.level!=null){if(obstacle!=null&&mc.level.getBlockState(obstacle).is(Blocks.STONE))mc.level.setBlock(obstacle,original,3);corridor.forEach((position,state)->mc.level.setBlock(position,state,3));corridor.clear();var board=mc.level.getScoreboard();if(teammate!=null){board.removePlayerFromTeam(teammate.getScoreboardName());teammate.discard();}if(other!=null)other.discard();if(team!=null){board.removePlayerFromTeam(ownName);board.removePlayerTeam(team);if(oldTeam!=null)board.addPlayerToTeam(ownName,oldTeam);}}
        if(mc.player!=null){mc.player.setYRot(yaw);mc.player.setXRot(pitch);}c.save();
    }
}
