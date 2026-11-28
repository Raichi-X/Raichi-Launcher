package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.resources.ResourceLocation;
/** Geometry and surfaces around the original hotbar; original items, decorations and bindings remain. */
public final class NativeHotbar {
    private NativeHotbar(){}
    private static long rendered;
    public static boolean enabled(){return RaichiClient.presentationEnabled("native_hotbar");}
    public static void begin(GuiGraphics g){var c=RaichiClient.CONFIG;float scale=(float)Math.max(.25,Math.min(c.nativeHotbarScale,(g.guiWidth()-8)/244.0));
        float x=(float)(g.guiWidth()*.5+c.nativeHotbarX),y=(float)(g.guiHeight()+c.nativeHotbarY);
        x=Math.clamp(x,Math.min(g.guiWidth()/2f,122*scale),Math.max(g.guiWidth()/2f,g.guiWidth()-122*scale));
        y=Math.clamp(y,26*scale,g.guiHeight());g.pose().pushMatrix();g.pose().translate(x,y);g.pose().scale(scale,scale);g.pose().translate(-g.guiWidth()/2f,-g.guiHeight());rendered++;
    }
    public static boolean surface(GuiGraphics g,ResourceLocation sprite,int x,int y,int w,int h){if(!enabled())return false;var c=RaichiClient.CONFIG;String path=sprite.getPath();
        boolean selection=path.equals("hud/hotbar_selection"),background=path.equals("hud/hotbar")||path.startsWith("hud/hotbar_offhand");
        if(!selection&&!background||c.nativeHotbarStyle.equals("NATIVE"))return false;
        if(background&&c.nativeHotbarStyle.equals("FLAT"))g.fill(x,y,x+w,y+h,c.nativeHotbarBackground);
        int color=selection?c.nativeHotbarAccent:c.nativeHotbarBorder;
        g.fill(x,y,x+w,y+1,color);g.fill(x,y+h-1,x+w,y+h,color);g.fill(x,y,x+1,y+h,color);g.fill(x+w-1,y,x+w,y+h,color);return true;
    }
    public static int tint(ResourceLocation sprite){if(!enabled())return -1;return sprite.getPath().equals("hud/hotbar_selection")?RaichiClient.CONFIG.nativeHotbarAccent:RaichiClient.CONFIG.nativeHotbarTint;}
    public static long rendered(){return rendered;}
}
