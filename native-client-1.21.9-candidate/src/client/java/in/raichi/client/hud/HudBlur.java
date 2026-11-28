package in.raichi.client.hud;

import com.mojang.blaze3d.pipeline.RenderPipeline;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.textures.*;
import in.raichi.client.RaichiClient;
import in.raichi.client.ui.StudioBackdrop;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.client.renderer.texture.AbstractTexture;
import net.minecraft.resources.ResourceLocation;

/** Optional card blur: one GPU copy, small card-only kernels, no CPU readback. */
public final class HudBlur {
    private static final ResourceLocation WORLD=ResourceLocation.fromNamespaceAndPath("raichi","hud_world_copy");
    private static final RenderPipeline[][] PIPELINES=new RenderPipeline[2][3];
    private static final boolean[][] CHECKED=new boolean[2][3],VALID=new boolean[2][3];
    private static final int[][] INSETS=new int[13][];
    private static WorldTexture snapshot;
    private static boolean ready,failed;
    private static long lastCaptureNanos;
    private static float previewX,previewY,previewWidth=1,previewHeight=1;
    static {
        for(int flip=0;flip<2;flip++)for(int i=0;i<3;i++){
            var original=RenderPipelines.GUI_TEXTURED;
            var b=RenderPipeline.builder().withLocation(ResourceLocation.fromNamespaceAndPath("raichi","pipeline/hud_blur_"+flip+"_"+i))
                .withVertexShader(original.getVertexShader()).withFragmentShader(ResourceLocation.fromNamespaceAndPath("raichi","core/hud_blur"))
                .withShaderDefine("BLUR_RADIUS",(i+1)*3).withShaderDefine("FLIP_Y",flip)
                .withVertexFormat(original.getVertexFormat(),original.getVertexFormatMode())
                .withDepthTestFunction(original.getDepthTestFunction()).withDepthWrite(false).withCull(false);
            original.getSamplers().forEach(b::withSampler);
            original.getUniforms().forEach(u->b.withUniform(u.name(),u.type()));
            original.getBlendFunction().ifPresent(b::withBlend);
            PIPELINES[flip][i]=b.build();
        }
        for(int radius=0;radius<INSETS.length;radius++){
            int[] insets=new int[radius];
            for(int y=0;y<radius;y++){double d=radius-y-.5;insets[y]=(int)Math.ceil(radius-Math.sqrt(radius*radius-d*d)-.5);}
            INSETS[radius]=insets;
        }
    }
    private HudBlur(){ }
    /**
     * Full-frame copies are bandwidth-bound, especially at 1440p/4K. Keep the
     * sampled glass current without submitting a framebuffer copy on every
     * Minecraft frame. Higher resolutions use a longer interval because their
     * copy cost grows with pixel count.
     */
    private static long captureIntervalNanos(int width,int height){
        long pixels=(long)width*height;
        if(pixels>=7_000_000L)return 83_333_333L; // 12 Hz at 4K-class sizes
        if(pixels>=3_000_000L)return 50_000_000L;  // 20 Hz at 1440p-class sizes
        return 33_333_333L;                       // 30 Hz through 1080p
    }
    /** Map card coordinates through the editor's current scale/translation to its world image. */
    public static void editorRegion(GuiGraphics g,int x,int y,int width,int height){
        var pose=g.pose();
        previewX=pose.m00()*x+pose.m10()*y+pose.m20();
        previewY=pose.m01()*x+pose.m11()*y+pose.m21();
        previewWidth=Math.max(1,Math.abs(pose.m00()*width));
        previewHeight=Math.max(1,Math.abs(pose.m11()*height));
    }
    private static final class WorldTexture extends AbstractTexture {
        final int width,height;
        WorldTexture(int w,int h){
            width=w;height=h;var device=RenderSystem.getDevice();
            texture=device.createTexture("Raichi optional HUD background",GpuTexture.USAGE_COPY_DST|GpuTexture.USAGE_TEXTURE_BINDING,TextureFormat.RGBA8,w,h,1,1);
            textureView=device.createTextureView(texture);
            texture.setAddressMode(AddressMode.CLAMP_TO_EDGE);
            texture.setTextureFilter(FilterMode.LINEAR,false);
        }
        boolean usable(){return texture!=null&&!texture.isClosed();}
    }
    public static void captureIfNeeded(){
        ready=false;var mc=Minecraft.getInstance();
        if(failed||mc.level==null||mc.screen!=null||!mc.isWindowActive()||RaichiClient.CONFIG.vanillaLook||RaichiClient.CONFIG.hudEffectsPerformanceMode)return;
        boolean requested=false;
        for(var w:RaichiClient.HUD.widgets()){
            if(!RaichiClient.effectiveEnabled(w.id()))continue;
            var p=RaichiClient.CONFIG.placement(w.id());
            if(!p.hidden&&p.background&&p.backgroundBlur>0){requested=true;break;}
        }
        if(!requested)return;
        try{
            var target=mc.getMainRenderTarget();int width=target.width,height=target.height;
            if(snapshot==null||!snapshot.usable()||snapshot.width!=width||snapshot.height!=height){
                snapshot=new WorldTexture(width,height);mc.getTextureManager().register(WORLD,snapshot);lastCaptureNanos=0;
            }
            long now=System.nanoTime();
            if(lastCaptureNanos!=0&&now-lastCaptureNanos<captureIntervalNanos(width,height)){
                ready=true;
                return;
            }
            RenderSystem.getDevice().createCommandEncoder().copyTextureToTexture(target.getColorTexture(),snapshot.getTexture(),0,0,0,0,0,width,height);
            lastCaptureNanos=now;ready=true;
        }catch(Exception error){failed=true;RaichiClient.reportError("hud-blur-copy",error);}
    }
    public static void draw(GuiGraphics g,int x,int y,int width,int height,int corners,int amount,boolean editor){
        if(amount<=0||RaichiClient.CONFIG.hudEffectsPerformanceMode||width<1||height<1||(!editor&&!ready))return;
        int flip=editor?0:1,index=Math.min(2,(amount-1)/4);
        try{
            if(!CHECKED[flip][index]){CHECKED[flip][index]=true;VALID[flip][index]=RenderSystem.getDevice().precompilePipeline(PIPELINES[flip][index]).isValid();}
            if(!VALID[flip][index])return;
            var texture=editor?StudioBackdrop.texture():WORLD;
            int tw=editor?StudioBackdrop.textureWidth():snapshot.width,th=editor?StudioBackdrop.textureHeight():snapshot.height;
            int r=Math.max(0,Math.min(12,Math.min(corners,Math.min(width,height)/2)));
            if(r==0){blit(g,texture,tw,th,PIPELINES[flip][index],x,y,width,height,editor);return;}
            int[] inset=INSETS[r];
            for(int row=0;row<r;){int end=row+1;while(end<r&&inset[end]==inset[row])end++;
                blit(g,texture,tw,th,PIPELINES[flip][index],x+inset[row],y+row,width-2*inset[row],end-row,editor);
                blit(g,texture,tw,th,PIPELINES[flip][index],x+inset[row],y+height-end,width-2*inset[row],end-row,editor);row=end;}
            blit(g,texture,tw,th,PIPELINES[flip][index],x,y+r,width,height-2*r,editor);
        }catch(Exception error){VALID[flip][index]=false;RaichiClient.reportError("hud-blur-render",error);}
    }
    private static void blit(GuiGraphics g,ResourceLocation texture,int tw,int th,RenderPipeline pipeline,int x,int y,int width,int height,boolean editor){
        if(width<=0||height<=0)return;
        var pose=g.pose();
        float nx=pose.m00()*x+pose.m10()*y+pose.m20(),ny=pose.m01()*x+pose.m11()*y+pose.m21();
        float sx=tw/(editor?previewWidth:(float)g.guiWidth()),sy=th/(editor?previewHeight:(float)g.guiHeight());
        float u=(nx-(editor?previewX:0))*sx,v=(ny-(editor?previewY:0))*sy;
        int rw=Math.max(1,Math.round(Math.abs(pose.m00()*width)*sx)),rh=Math.max(1,Math.round(Math.abs(pose.m11()*height)*sy));
        g.blit(pipeline,texture,x,y,u,v,width,height,rw,rh,tw,th,0xFFFFFFFF);
    }
}
