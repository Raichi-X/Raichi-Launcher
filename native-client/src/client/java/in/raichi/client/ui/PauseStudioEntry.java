package in.raichi.client.ui;

import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.fabricmc.fabric.api.client.screen.v1.Screens;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Add our entry in unused space; never move another mod's pause-menu control. */
public final class PauseStudioEntry {
    private PauseStudioEntry() { }
    public static void install(Minecraft client, Screen screen, int width, int height) {
        RaichiButton entry=RaichiButton.create(Component.literal("Raichi HUD Studio"),
            b->client.setScreen(new HudEditorScreen(screen))).bounds(8,8,Math.min(136,width-16),20).build();
        Screens.getButtons(screen).add(entry);
        ScreenEvents.beforeRender(screen).register((shown,g,mx,my,delta)->place(entry,shown,width,height));
        place(entry,screen,width,height);
    }
    private static void place(RaichiButton entry,Screen screen,int width,int height) {
        int[][] corners={{width-entry.getWidth()-8,8},{8,8},
            {width-entry.getWidth()-8,height-28},{8,height-28}};
        for(var corner:corners) {
            int x=corner[0],y=corner[1]; boolean free=x>=0&&y>=0;
            for(AbstractWidget other:Screens.getButtons(screen)) {
                if(other==entry||!other.visible)continue;
                if(x<other.getRight()+4&&x+entry.getWidth()>other.getX()-4
                    &&y<other.getBottom()+4&&y+20>other.getY()-4){free=false;break;}
            }
            if(free){entry.setX(x);entry.setY(y);entry.visible=true;return;}
        }
        // Right Shift and the configurable Studio key remain available.
        entry.visible=false;
    }
}
