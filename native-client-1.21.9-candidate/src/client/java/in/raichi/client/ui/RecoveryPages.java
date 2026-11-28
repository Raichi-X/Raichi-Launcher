package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.DeathMemory;
import in.raichi.client.tools.RecoveryCoordinator;
import java.util.List;

final class RecoveryPages {
    static void preview(net.minecraft.client.gui.GuiGraphics g,net.minecraft.client.gui.Font font,String page,int x,int y,int w,int h){
        StudioIcons.draw(g,page,x+w/2-24,y+Math.max(0,h/4-30),48,StudioTheme.ACCENT);
        String[] lines=page.equals("Connection")?new String[]{RaichiClient.CONFIG.enabled("auto_reconnect")?"Automatic reconnect enabled":"Automatic reconnect is off","Previously joined servers only","Up to "+RaichiClient.CONFIG.reconnectAttempts+" attempts","Stop from the disconnect screen"}:new String[]{"Your observed death locations","Current player and world only","Save a waypoint when you choose","32 recent records retained"};
        int top=y+Math.max(64,h/2-5);for(int i=0;i<lines.length&&top+i*24<y+h-8;i++)StudioText.center(g,font,StudioText.fit(font,lines[i],Math.max(10,w-16),false),x+w/2,top+i*24,i==0?StudioTheme.TEXT:StudioTheme.MUTED);
    }
    static boolean handles(String page){return List.of("Connection","Deaths").contains(page);}
    static int build(StudioSectionScreen screen,String page,int y){var c=RaichiClient.CONFIG;var mc=screen.client();
        if(page.equals("Connection")){
            y=screen.toggle("Automatic reconnect · off by default",()->c.enabled("auto_reconnect"),()->{c.setEnabled("auto_reconnect",!c.enabled("auto_reconnect"));if(!c.enabled("auto_reconnect"))RecoveryCoordinator.stop();},y);
            y=screen.slider("Initial delay",1,60,1,c.reconnectInitialSeconds,v->c.reconnectInitialSeconds=v,v->(int)v+" s",y);
            y=screen.toggle("Increase delay after failed attempts",()->c.reconnectIncreasingDelay,()->c.reconnectIncreasingDelay=!c.reconnectIncreasingDelay,y);
            y=screen.slider("Extra delay per attempt",0,30,1,c.reconnectIncrementSeconds,v->c.reconnectIncrementSeconds=v,v->(int)v+" s",y);
            y=screen.slider("Maximum delay",1,120,1,c.reconnectMaximumSeconds,v->c.reconnectMaximumSeconds=v,v->(int)v+" s",y);
            y=screen.slider("Attempt limit",1,20,1,c.reconnectAttempts,v->c.reconnectAttempts=(int)v,v->(int)v+" attempts",y);
            y=screen.button(()->"Stop pending reconnect",()->{RecoveryCoordinator.stop();screen.message("Reconnect stopped");},y);
            y=screen.button(()->"Death location & history",()->mc.setScreen(new StudioSectionScreen(screen,"Deaths")),y);
        }else{
            y=screen.toggle("Remember observed own deaths",()->c.enabled("death_info"),()->c.setEnabled("death_info",!c.enabled("death_info")),y);
            y=screen.toggle("Local chat location message",()->c.deathChatMessage,()->c.deathChatMessage=!c.deathChatMessage,y);
            y=screen.toggle("Death-screen coordinates",()->c.deathScreenCoordinates,()->c.deathScreenCoordinates=!c.deathScreenCoordinates,y);
            y=screen.button(()->"Save latest death as a waypoint",()->screen.message(DeathMemory.addWaypoint(mc,DeathMemory.latest(mc))),y);
            var entries=DeathMemory.context(mc);if(entries.isEmpty())y=screen.button(()->"No observed deaths in this world",()->screen.message("Enable recording before an alive-to-dead transition"),y);
            for(int i=entries.size()-1;i>=0;i--){var entry=entries.get(i);y=screen.button(()->DeathMemory.time(entry)+" · "+DeathMemory.coordinates(entry)+" · "+entry.dimension,()->screen.message(DeathMemory.addWaypoint(mc,entry)),y);}
            y=screen.button(()->"Clear this world’s death history",()->mc.setScreen(new net.minecraft.client.gui.screens.ConfirmScreen(yes->{if(yes)DeathMemory.clearContext(mc);mc.setScreen(new StudioSectionScreen(screen,"Deaths"));},net.minecraft.network.chat.Component.literal("Clear death history?"),net.minecraft.network.chat.Component.literal("Remove this player’s recorded deaths in the current world. Saved waypoints remain."))),y);
        }return y;
    }
}
