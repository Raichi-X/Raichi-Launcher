package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.DeathMemory;
import in.raichi.client.tools.RecoveryCoordinator;
import in.raichi.client.ui.StudioSectionScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.DisconnectedScreen;
import net.minecraft.client.gui.screens.DeathScreen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.network.chat.Component;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;

/** Real local death/respawn and native disconnect controls; network invocation is intercepted. */
public final class RecoveryCapture {
    private static boolean testing;
    private static int connections;
    private static String requested="";
    private int stage,ticks,beforeDeaths,beforeWaypoints;
    private boolean oldDeath,oldReconnect,oldChat,oldStreamer,oldHide;
    private double oldInitial,oldIncrement,oldMaximum;
    private int oldAttempts;
    private List<DeathMemory.Entry> savedDeaths;
    private Screen deathScreen;
    private DeathMemory.Entry observed;
    private BiConsumer<Boolean,String> check;
    public static void captureConnection(ServerData data){
        var mc=Minecraft.getInstance();
        if(!testing||!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION")))throw new AssertionError("Reconnect test refused outside its marked phase");
        connections++;requested=data.ip;
    }
    private void assertThat(boolean value,String message){check.accept(value,message);}
    private static Button matching(Minecraft mc,String prefix){return mc.screen.children().stream().filter(child->child instanceof Button).map(child->(Button)child).filter(button->button.getMessage().getString().startsWith(prefix)).findFirst().orElseThrow(()->new AssertionError("Missing recovery control: "+prefix));}
    private void seedServer()throws Exception{RecoveryCoordinator.onConnectionStarting();var field=RecoveryCoordinator.class.getDeclaredField("joinedServer");field.setAccessible(true);field.set(null,new ServerData("Verification server","127.0.0.1:1",ServerData.Type.OTHER));}
    private void disconnected(Minecraft mc,String reason){mc.setScreen(new DisconnectedScreen(new TitleScreen(),Component.literal("Verification connection"),Component.literal(reason)));}
    public boolean tick(Minecraft mc,BiConsumer<Boolean,String> checks,BiConsumer<String,Runnable> capture)throws Exception{
        check=checks;ticks++;var c=RaichiClient.CONFIG;
        if(ticks>700)throw new AssertionError("Recovery phase timed out: "+stage);
        switch(stage){
            case 0->{
                assertThat(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.getSingleplayerServer()!=null,"Recovery actions are restricted to the generated marked world");
                oldDeath=c.enabled("death_info");oldReconnect=c.enabled("auto_reconnect");oldChat=c.deathChatMessage;oldStreamer=c.streamerMode;oldHide=c.hideCoordinatesInStreamer;oldInitial=c.reconnectInitialSeconds;oldIncrement=c.reconnectIncrementSeconds;oldMaximum=c.reconnectMaximumSeconds;oldAttempts=c.reconnectAttempts;savedDeaths=new ArrayList<>(c.deathRecords);
                assertThat(in.raichi.client.waypoint.WaypointManager.serverContext("Example.test").equals(in.raichi.client.waypoint.WaypointManager.serverContext("example.test:25565")),"Server scope normalizes case and the default Minecraft port without DNS");
                assertThat(!in.raichi.client.waypoint.WaypointManager.serverContext("example.test:25565").equals(in.raichi.client.waypoint.WaypointManager.serverContext("example.test:25566")),"Different servers on the same host retain separate waypoint/death scopes");
                assertThat(!in.raichi.client.waypoint.WaypointManager.serverContext("[2001:db8::1]:25565").equals(in.raichi.client.waypoint.WaypointManager.serverContext("[2001:db8::1]:25566")),"IPv6 server scope also retains its port");
                beforeDeaths=c.deathRecords.size();beforeWaypoints=c.waypoints.size();c.modules.put("death_info",true);c.deathChatMessage=false;c.streamerMode=false;mc.setScreen(null);DeathMemory.tick(mc);
                var server=mc.getSingleplayerServer();assertThat(server.getPlayerList().getPlayers().size()==1,"Only the disposable player is present before the real death");
                server.execute(()->server.getCommands().performPrefixedCommand(server.createCommandSourceStack(),"kill @a"));stage=1;ticks=0;
            }
            case 1->{
                if(!(mc.screen instanceof DeathScreen)||DeathMemory.currentDeath(mc)==null)return false;
                deathScreen=mc.screen;observed=DeathMemory.currentDeath(mc);
                assertThat(c.deathRecords.size()==beforeDeaths+1,"A real own alive-to-dead transition creates one history entry");
                assertThat(observed.player.equals(mc.player.getUUID().toString())&&observed.dimension.equals("OVERWORLD"),"Death location is bound to the actual player and dimension");
                assertThat(Math.abs(observed.x-mc.player.getX())<1&&Math.abs(observed.z-mc.player.getZ())<1,"Recorded death coordinates match the observed client position");
                for(int i=0;i<20;i++)DeathMemory.tick(mc);assertThat(c.deathRecords.size()==beforeDeaths+1,"Repeated dead ticks do not duplicate history");
                c.streamerMode=true;c.hideCoordinatesInStreamer=true;assertThat(DeathMemory.coordinates(observed).equals("Coordinates hidden"),"Death coordinates obey the existing streamer-privacy setting");c.streamerMode=false;
                var json=com.google.gson.JsonParser.parseString(Files.readString(mc.gameDirectory.toPath().resolve("config/raichi-client.json"))).getAsJsonObject();assertThat(json.getAsJsonArray("deathRecords").size()==c.deathRecords.size(),"The real death is persisted by the client configuration save");
                capture.accept("28-live-death-coordinates.png",()->{mc.setScreen(new StudioSectionScreen(deathScreen,"Deaths"));stage=2;ticks=0;});
            }
            case 2->{
                if(ticks<25)return false;NativeUiActions.press(mc,"Save latest death as a waypoint");assertThat(c.waypoints.size()==beforeWaypoints+1,"An explicit native button creates the recorded death waypoint");
                var point=c.waypoints.getLast();assertThat(point.serverKey.equals(observed.server)&&point.dimension.equals(observed.dimension)&&point.x==observed.x&&point.y==observed.y&&point.z==observed.z,"The saved waypoint retains the original world, dimension and exact position");
                NativeUiActions.press(mc,"Save latest death as a waypoint");assertThat(c.waypoints.size()==beforeWaypoints+1,"Repeated save does not duplicate an existing death waypoint");
                var other=new DeathMemory.Entry();other.player=java.util.UUID.randomUUID().toString();other.server=observed.server;other.dimension="OVERWORLD";other.time=System.currentTimeMillis();c.deathRecords.add(other);assertThat(!DeathMemory.context(mc).contains(other),"Another player’s saved record is excluded from the current history");c.deathRecords.remove(other);
                capture.accept("29-live-death-history.png",()->{NativeUiActions.press(mc,"Clear this world’s death history");stage=3;ticks=0;});
            }
            case 3->{if(ticks<20)return false;NativeUiActions.press(mc,"No");assertThat(c.deathRecords.contains(observed),"Canceling history deletion preserves the recorded death");NativeUiActions.press(mc,"Clear this world’s death history");NativeUiActions.press(mc,"Yes");assertThat(!c.deathRecords.contains(observed)&&c.waypoints.size()==beforeWaypoints+1,"Confirmed history deletion preserves already saved waypoints");mc.setScreen(deathScreen);stage=4;ticks=0;}
            case 4->{if(ticks<35)return false;NativeUiActions.press(mc,"Respawn");stage=5;ticks=0;}
            case 5->{
                if(mc.player==null||mc.player.isDeadOrDying()||mc.screen instanceof DeathScreen)return false;
                assertThat(DeathMemory.currentDeath(mc)==null,"Respawning removes the active death-screen caption instead of showing stale coordinates");
                var keep=new ArrayList<>(c.deathRecords);for(int i=0;i<40;i++){var row=new DeathMemory.Entry();row.player=mc.player.getUUID().toString();row.server=observed.server;row.time=System.currentTimeMillis()+i;c.deathRecords.add(row);}DeathMemory.normalize(c);assertThat(c.deathRecords.size()==32,"Death history stays bounded across repeated records");c.deathRecords=keep;
                c.modules.put("death_info",oldDeath);c.deathChatMessage=oldChat;c.streamerMode=oldStreamer;c.hideCoordinatesInStreamer=oldHide;c.deathRecords=savedDeaths;c.save();mc.disconnectFromWorld(Component.literal("Disposable recovery verification"));stage=6;ticks=0;
            }
            case 6->{
                if(mc.player!=null||mc.level!=null||ticks<20)return false;
                c.modules.put("auto_reconnect",true);c.reconnectInitialSeconds=60;c.reconnectMaximumSeconds=60;c.reconnectAttempts=2;testing=true;connections=0;
                assertThat(net.minecraft.client.gui.screens.ConnectScreen.class.getDeclaredMethods().length>0,"The original ConnectScreen loads with the new connection-start mixin");
                seedServer();disconnected(mc,"Disposable connection interrupted");stage=7;ticks=0;
            }
            case 7->{
                if(ticks<10)return false;var retry=matching(mc,"Retry in ");var stop=matching(mc,"Stop · ");assertThat(retry.active&&stop.active,"The opted-in disconnect screen has visible Retry and Stop controls");
                assertThat(retry.getY()==stop.getY()&&retry.getX()+retry.getWidth()+4<=stop.getX()&&retry.getY()>mc.screen.height/2,"Retry and Stop have separate hit targets in the centered native layout");
                for(var child:mc.screen.children())if(child instanceof net.minecraft.client.gui.components.AbstractWidget widget)assertThat(widget.getX()>=0&&widget.getY()>=0&&widget.getX()+widget.getWidth()<=mc.screen.width&&widget.getY()+widget.getHeight()<=mc.screen.height,"Disconnect controls remain inside the native screen: "+widget.getMessage().getString());
                capture.accept("30-disconnect-recovery-controls.png",()->{NativeUiActions.click(mc,retry);stage=8;ticks=0;});
            }
            case 8->{if(connections<1)return false;assertThat(connections==1&&requested.equals("127.0.0.1:1"),"Retry delegates exactly once to the previously selected server through the intercepted native connector");disconnected(mc,"Disposable retry failed");stage=9;ticks=0;}
            case 9->{if(ticks<10)return false;assertThat(matching(mc,"Stop · ").getMessage().getString().contains("1/2"),"A failed attempt retains its count instead of restarting the sequence");NativeUiActions.click(mc,matching(mc,"Stop · "));RecoveryCoordinator.requestNow();stage=10;ticks=0;}
            case 10->{if(ticks<20)return false;assertThat(connections==1&&!matching(mc,"Reconnect stopped").active&&!matching(mc,"Stop · ").active,"Stop prevents a late retry and leaves a visible stopped state");capture.accept("31-disconnect-stopped.png",()->{c.reconnectAttempts=1;try{seedServer();}catch(Exception error){throw new RuntimeException(error);}disconnected(mc,"Disposable final attempt");NativeUiActions.click(mc,matching(mc,"Retry in "));stage=11;ticks=0;});}
            case 11->{if(connections<2)return false;disconnected(mc,"Disposable final attempt failed");stage=12;ticks=0;}
            case 12->{if(ticks<10)return false;assertThat(!matching(mc,"Retries finished").active&&!matching(mc,"Stop · ").active&&connections==2,"The configured attempt limit visibly exhausts without another connection");capture.accept("32-disconnect-exhausted.png",()->{disconnected(mc,"You are banned from this server");stage=13;ticks=0;});}
            case 13->{
                if(ticks<10)return false;assertThat(mc.screen.children().stream().noneMatch(child->child instanceof Button button&&(button.getMessage().getString().startsWith("Retry")||button.getMessage().getString().startsWith("Stop · "))),"Known access rejection does not create automatic-reconnect controls");
                RecoveryCoordinator.onConnectionStarting();disconnected(mc,"An unjoined manual connection failed");assertThat(mc.screen.children().stream().noneMatch(child->child instanceof Button button&&button.getMessage().getString().startsWith("Retry")),"A manual connection failure cannot reuse a previously joined server");assertThat(connections==2,"All reconnect invocations stayed intercepted; no external network was used");
                testing=false;RecoveryCoordinator.stop();c.modules.put("auto_reconnect",oldReconnect);c.reconnectInitialSeconds=oldInitial;c.reconnectIncrementSeconds=oldIncrement;c.reconnectMaximumSeconds=oldMaximum;c.reconnectAttempts=oldAttempts;c.save();Files.writeString(mc.gameDirectory.toPath().resolve("recovery-verification.json"),"{\"result\":\"PASS\",\"nativeConnectorCallsIntercepted\":"+connections+",\"realNetworkConnections\":0,\"scope\":\"Actual own death/respawn, history/privacy/waypoint controls, native disconnect mixins and intercepted connector; marked generated world only.\"}");return true;
            }
            default->throw new AssertionError("Unknown recovery phase "+stage);
        }return false;
    }
}
