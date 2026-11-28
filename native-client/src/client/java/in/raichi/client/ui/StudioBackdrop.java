package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.resources.Identifier;
import com.mojang.blaze3d.platform.NativeImage;

/** One world snapshot per Studio visit; never a readback or landscape rebuild per frame. */
public final class StudioBackdrop {
    private static final Identifier WORLD=Identifier.fromNamespaceAndPath("raichi","studio_world_preview");
    private static final Identifier SOFT=Identifier.fromNamespaceAndPath("raichi","studio_world_soft");
    private static final Identifier FALLBACK=Identifier.fromNamespaceAndPath("raichi","textures/ui/studio-landscape.png");
    private static boolean requested,pending,ready;
    private static int generation,textureWidth=768,textureHeight=432;
    private static int softWidth,softHeight; private static long readyAt;
    private StudioBackdrop(){ }
    public static boolean ready(){return ready;}
    public static Identifier texture(){return ready?WORLD:FALLBACK;}
    public static int textureWidth(){return ready?textureWidth:768;}
    public static int textureHeight(){return ready?textureHeight:432;}
    public static void request(){requested=true;ready=false;generation++;}
    /** Observes the framebuffer before native HUD rendering without cancelling any hooks. */
    public static void captureIfRequested(){
        var mc=Minecraft.getInstance();
        if(!requested||pending||!(mc.screen instanceof StudioScreen)||mc.level==null)return;
        requested=false;if(RaichiClient.CONFIG.hudEffectsPerformanceMode)return;
        pending=true;final int visit=generation;
        try{Screenshot.takeScreenshot(mc.getMainRenderTarget(),image->mc.execute(()->{
            NativeImage scaled=null,soft=null;
            try{
                if(visit!=generation||!(mc.screen instanceof StudioScreen))return;
                double downsample=Math.min(1,Math.min(768.0/image.getWidth(),768.0/image.getHeight()));
                int w=Math.max(1,(int)Math.round(image.getWidth()*downsample)),h=Math.max(1,(int)Math.round(image.getHeight()*downsample));
                scaled=new NativeImage(w,h,false);
                image.resizeSubRectTo(0,0,image.getWidth(),image.getHeight(),scaled);
                double softScale=Math.min(1,Math.min(192.0/w,192.0/h));
                int sw=Math.max(1,(int)Math.round(w*softScale)),sh=Math.max(1,(int)Math.round(h*softScale));
                soft=new NativeImage(sw,sh,false);
                scaled.resizeSubRectTo(0,0,w,h,soft);
                frost(soft);
                mc.getTextureManager().register(SOFT,new DynamicTexture(()->"Raichi cached soft Studio backdrop",soft){
                    {sampler=com.mojang.blaze3d.systems.RenderSystem.getSamplerCache().getSampler(
                        com.mojang.blaze3d.textures.AddressMode.CLAMP_TO_EDGE,com.mojang.blaze3d.textures.AddressMode.CLAMP_TO_EDGE,
                        com.mojang.blaze3d.textures.FilterMode.LINEAR,com.mojang.blaze3d.textures.FilterMode.LINEAR,false);}
                });
                soft=null;
                softWidth=sw;softHeight=sh;readyAt=System.nanoTime();
                mc.getTextureManager().register(WORLD,new DynamicTexture(()->"Raichi cached Studio world",scaled){
                    {sampler=com.mojang.blaze3d.systems.RenderSystem.getSamplerCache().getClampToEdge(com.mojang.blaze3d.textures.FilterMode.LINEAR);}
                });
                scaled=null;
                textureWidth=w;textureHeight=h;ready=true;
            }catch(Exception error){RaichiClient.reportError("studio-preview",error);}
            finally{if(scaled!=null)scaled.close();if(soft!=null)soft.close();image.close();pending=false;}
        }));}catch(Exception error){pending=false;RaichiClient.reportError("studio-preview-capture",error);}
    }
    public static void drawSoftBackground(GuiGraphics g,int width,int height,float opacity){
        if(!ready||RaichiClient.CONFIG.hudEffectsPerformanceMode)return;
        float elapsed=Math.clamp((System.nanoTime()-readyAt)/160_000_000f,0,1);
        float fade=RaichiClient.CONFIG.reducedMotion?1:1-(1-elapsed)*(1-elapsed)*(1-elapsed);
        cover(g,SOFT,softWidth,softHeight,0,0,width,height,opacity*fade);
    }
    /** The actual captured world, center-cropped rather than stretched into the preview. */
    public static void drawCover(GuiGraphics g,int x,int y,int width,int height,float opacity){
        if(width<1||height<1)return;
        if(!ready){
            int top=StudioTheme.opacity(0xFF151922,opacity),bottom=StudioTheme.opacity(0xFF0F1219,opacity);
            g.fillGradient(x,y,x+width,y+height,top,bottom);return;
        }
        cover(g,WORLD,textureWidth,textureHeight,x,y,width,height,opacity);
    }
    private static void cover(GuiGraphics g,Identifier texture,int sourceWidth,int sourceHeight,int x,int y,int width,int height,float opacity){
        if(width<1||height<1||sourceWidth<1||sourceHeight<1)return;
        double targetRatio=width/(double)height,sourceRatio=sourceWidth/(double)sourceHeight;
        int cropWidth=sourceWidth,cropHeight=sourceHeight;
        if(sourceRatio>targetRatio)cropWidth=Math.clamp((int)Math.round(sourceHeight*targetRatio),1,sourceWidth);
        else cropHeight=Math.clamp((int)Math.round(sourceWidth/targetRatio),1,sourceHeight);
        float u=(sourceWidth-cropWidth)/2f,v=(sourceHeight-cropHeight)/2f;
        g.blit(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED,texture,x,y,u,v,width,height,cropWidth,cropHeight,sourceWidth,sourceHeight,StudioTheme.opacity(0xFFFFFFFF,opacity));
    }
    /** Small separable box kernels approximate frost once per visit, never per frame. */
    private static void frost(NativeImage image){
        int width=image.getWidth(),height=image.getHeight(),radius=4;
        int[] source=image.getPixels(),temporary=new int[source.length];
        for(int y=0;y<height;y++)for(int x=0;x<width;x++){
            int a=0,r=0,g=0,b=0;
            for(int d=-radius;d<=radius;d++){int c=source[y*width+Math.clamp(x+d,0,width-1)];a+=c>>>24;r+=c>>16&255;g+=c>>8&255;b+=c&255;}
            int n=radius*2+1;temporary[y*width+x]=(a/n<<24)|(r/n<<16)|(g/n<<8)|b/n;
        }
        for(int y=0;y<height;y++)for(int x=0;x<width;x++){
            int a=0,r=0,g=0,b=0;
            for(int d=-radius;d<=radius;d++){int c=temporary[Math.clamp(y+d,0,height-1)*width+x];a+=c>>>24;r+=c>>16&255;g+=c>>8&255;b+=c&255;}
            int n=radius*2+1;image.setPixel(x,y,(a/n<<24)|(r/n<<16)|(g/n<<8)|b/n);
        }
    }
    public static void draw(GuiGraphics g,int x,int y,int width,int height){
        if(width<1||height<1)return;
        in.raichi.client.hud.HudBlur.editorRegion(g,x,y,width,height);
        drawCover(g,x,y,width,height,1);
        g.fill(x,y,x+width,y+height,0x13070A11);
    }
    public static void landscape(GuiGraphics g,int x,int y,int width,int height){
        if(width<1||height<1)return;
        drawCover(g,x,y,width,height,1);
    }
}
