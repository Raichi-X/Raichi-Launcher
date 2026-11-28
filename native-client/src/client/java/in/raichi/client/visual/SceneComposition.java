package in.raichi.client.visual;

import com.mojang.blaze3d.pipeline.RenderPipeline;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.textures.*;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.client.renderer.texture.AbstractTexture;
import net.minecraft.resources.Identifier;

/** Optional world-only color and previous-frame composition; no CPU pixel readback. */
public final class SceneComposition {
    private static final Identifier[] IDS={id("scene_current"),id("scene_previous")};
    private static final WorldTexture[] textures=new WorldTexture[2];
    private static Object level;
    private static int current,hue=Integer.MIN_VALUE;
    private static RenderPipeline pipeline;
    private static boolean valid,failed,history;
    private static long frames;
    private SceneComposition(){}
    private static Identifier id(String value){return Identifier.fromNamespaceAndPath("raichi",value);}
    private static final class WorldTexture extends AbstractTexture {
        final int width,height;
        WorldTexture(int w,int h){width=w;height=h;var device=RenderSystem.getDevice();
            texture=device.createTexture("Raichi optional scene history",GpuTexture.USAGE_COPY_DST|GpuTexture.USAGE_TEXTURE_BINDING,TextureFormat.RGBA8,w,h,1,1);
            textureView=device.createTextureView(texture);
            sampler=RenderSystem.getSamplerCache().getSampler(AddressMode.CLAMP_TO_EDGE,AddressMode.CLAMP_TO_EDGE,FilterMode.LINEAR,FilterMode.LINEAR,false);
        }
    }
    private static RenderPipeline pipeline(int degrees){
        if(pipeline!=null&&degrees==hue)return pipeline;
        var source=RenderPipelines.GUI_TEXTURED;
        var builder=RenderPipeline.builder().withLocation(id("pipeline/scene_"+(degrees+180)))
            .withVertexShader(source.getVertexShader()).withFragmentShader(id("core/scene_composition"))
            .withShaderDefine("HUE_DEGREES",degrees).withVertexFormat(source.getVertexFormat(),source.getVertexFormatMode())
            .withDepthTestFunction(source.getDepthTestFunction()).withDepthWrite(false).withCull(false);
        source.getSamplers().forEach(builder::withSampler);source.getUniforms().forEach(u->builder.withUniform(u.name(),u.type()));source.getBlendFunction().ifPresent(builder::withBlend);
        pipeline=builder.build();hue=degrees;valid=RenderSystem.getDevice().precompilePipeline(pipeline).isValid();return pipeline;
    }
    public static void render(GuiGraphics graphics){
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        boolean color=RaichiClient.presentationEnabled("scene_color"),motion=RaichiClient.presentationEnabled("scene_motion")&&!c.reducedMotion;
        if(failed||(!color&&!motion)||mc.level==null||mc.screen!=null||!mc.isWindowActive()||c.hudEffectsPerformanceMode){release();return;}
        try{
            var target=mc.getMainRenderTarget();int width=target.width,height=target.height;
            if(level!=mc.level||textures[0]==null||textures[0].width!=width||textures[0].height!=height||motion!=(textures[1]!=null)){
                release();level=mc.level;
                for(int i=0;i<(motion?2:1);i++){textures[i]=new WorldTexture(width,height);mc.getTextureManager().register(IDS[i],textures[i]);}
            }
            int degrees=color?(int)Math.round(c.sceneHue/5)*5:0;var shader=pipeline(degrees);if(!valid){release();return;}
            RenderSystem.getDevice().createCommandEncoder().copyTextureToTexture(target.getColorTexture(),textures[current].getTexture(),0,0,0,0,0,width,height);
            int rgb=(encode(color?c.sceneBrightness:1)<<16)|(encode(color?c.sceneContrast:1)<<8)|encode(color?c.sceneSaturation:1);
            draw(graphics,shader,IDS[current],width,height,0xFF000000|rgb);
            if(motion&&history&&c.sceneMotionAmount>0)draw(graphics,shader,IDS[1-current],width,height,((int)Math.round(c.sceneMotionAmount*255)<<24)|rgb);
            history=motion;current=motion?1-current:0;frames++;
        }catch(Exception error){failed=true;release();RaichiClient.reportError("scene-composition",error);}
    }
    private static int encode(double value){return Math.clamp((int)Math.round(value*127.5),0,255);}
    private static void draw(GuiGraphics g,RenderPipeline shader,Identifier texture,int tw,int th,int color){g.blit(shader,texture,0,0,0,0,g.guiWidth(),g.guiHeight(),tw,th,tw,th,color);}
    public static void release(){
        history=false;level=null;current=0;var manager=Minecraft.getInstance().getTextureManager();
        for(int i=0;i<2;i++)if(textures[i]!=null){manager.release(IDS[i]);textures[i]=null;}
    }
    public static boolean historyReady(){return history;}
    public static boolean shaderValid(){return valid&&!failed;}
    public static long renderedFrames(){return frames;}
    public static int width(){return textures[0]==null?0:textures[0].width;}
    public static void resourceReload(){release();pipeline=null;hue=Integer.MIN_VALUE;valid=false;failed=false;}
}
