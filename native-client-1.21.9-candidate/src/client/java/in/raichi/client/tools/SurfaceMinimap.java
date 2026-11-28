package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.levelgen.Heightmap;

/** Small surface-only map of already-loaded chunks. Bounded tick work, one draw per frame. */
public final class SurfaceMinimap {
    private static final int SIDE=33;
    private static final ResourceLocation TEXTURE=ResourceLocation.fromNamespaceAndPath("raichi","surface-minimap");
    private static DynamicTexture texture;
    private static Object world;
    private static int cursor,centerX,centerZ,completedX,completedZ;
    private static long completeAt;
    private static boolean ready;
    private SurfaceMinimap(){ }
    public static void close(){var mc=Minecraft.getInstance();if(texture!=null){mc.getTextureManager().release(TEXTURE);texture=null;}world=null;ready=false;cursor=0;completeAt=0;}
    public static void tick(Minecraft mc){
        if(!RaichiClient.effectiveEnabled("minimap")||mc.level==null||mc.player==null){if(texture!=null)close();return;}
        if(world!=mc.level){close();world=mc.level;texture=new DynamicTexture(()->"Raichi surface minimap",SIDE,SIDE,false);mc.getTextureManager().register(TEXTURE,texture);}
        if(cursor==0){if(System.nanoTime()-completeAt<1_000_000_000L)return;centerX=mc.player.blockPosition().getX();centerZ=mc.player.blockPosition().getZ();}
        var image=texture.getPixels();if(image==null)return;
        // 48 loaded column reads per tick; never request/generate a missing chunk.
        for(int budget=0;budget<48&&cursor<SIDE*SIDE;budget++,cursor++){
            int px=cursor%SIDE,pz=cursor/SIDE,x=centerX+px-SIDE/2,z=centerZ+pz-SIDE/2,color=0xFF20212C;
            if(mc.level.hasChunkAt(new BlockPos(x,mc.player.blockPosition().getY(),z))){int y=mc.level.getHeight(Heightmap.Types.WORLD_SURFACE,x,z)-1;var pos=new BlockPos(x,y,z);var state=mc.level.getBlockState(pos);int map=state.getMapColor(mc.level,pos).col;if(map!=0)color=0xFF000000|map;}
            image.setPixel(px,pz,color);
        }
        if(cursor==SIDE*SIDE){texture.upload();cursor=0;completedX=centerX;completedZ=centerZ;completeAt=System.nanoTime();ready=true;}
    }
    public static void draw(GuiGraphics g,int x,int y,int size,boolean sample){
        if(ready&&texture!=null&&!sample)g.blit(RenderPipelines.GUI_TEXTURED,TEXTURE,x,y,0,0,size,size,SIDE,SIDE);
        else{g.fill(x,y,x+size,y+size,0xFF202D2A);for(int i=0;i<6;i++)g.fill(x+i*size/6,y+(i%3)*size/4,x+(i+1)*size/6,y+size,0xFF273B30+i*0x010202);}
        var mc=Minecraft.getInstance();int px=x+size/2,pz=y+size/2;
        if(!sample&&ready&&mc.player!=null){px=x+(mc.player.blockPosition().getX()-completedX+SIDE/2)*size/SIDE;pz=y+(mc.player.blockPosition().getZ()-completedZ+SIDE/2)*size/SIDE;}
        px=Math.clamp(px,x+2,x+size-3);pz=Math.clamp(pz,y+2,y+size-3);
        g.fill(px-2,pz-2,px+3,pz+3,0xE511111A);g.fill(px-1,pz-1,px+2,pz+2,RaichiClient.CONFIG.hudAccentArgb);
    }
}
