package in.raichi.client.ui;

import com.mojang.blaze3d.pipeline.RenderPipeline;
import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.resources.ResourceLocation;

/** Coverage-aware sampling only for Raichi's own outline-font atlases. */
public final class StudioFontPipeline {
    private static final RenderPipeline PIPELINE=create();
    private static boolean checked,usable;
    private static long requests;
    private static final java.util.Set<String> observed=new java.util.LinkedHashSet<>();
    private static int observedCalls;
    public static void observe(net.minecraft.client.gui.font.TextRenderable value){
        if(observed.size()>=12||observedCalls++>=160)return;
        String font=value instanceof in.raichi.client.mixin.LegacyGlyphStyleAccess styled?styled.raichi$glyphStyle().getFont().toString():value.getClass().getName();
        var view=value.textureView();observed.add(font+" / "+(view==null?"none":view.texture().getLabel()+" / "+view.texture().getFormat()));
    }
    private StudioFontPipeline() { }
    private static RenderPipeline create(){
        var base=RenderPipelines.GUI_TEXT_INTENSITY;
        var builder=RenderPipeline.builder().withLocation(ResourceLocation.fromNamespaceAndPath("raichi","pipeline/smooth_text"))
            .withVertexShader(base.getVertexShader()).withFragmentShader(ResourceLocation.fromNamespaceAndPath("raichi","core/smooth_text"))
            .withVertexFormat(base.getVertexFormat(),base.getVertexFormatMode())
            .withDepthTestFunction(base.getDepthTestFunction()).withDepthWrite(base.isWriteDepth())
            .withColorWrite(base.isWriteColor(),base.isWriteAlpha()).withCull(base.isCull());
        base.getSamplers().forEach(builder::withSampler);
        base.getUniforms().forEach(uniform->builder.withUniform(uniform.name(),uniform.type()));
        base.getShaderDefines().flags().forEach(builder::withShaderDefine);
        base.getBlendFunction().ifPresent(builder::withBlend);
        return builder.build();
    }
    public static RenderPipeline get(){
        requests++;
        if(!checked){checked=true;usable=RenderSystem.getDevice().precompilePipeline(PIPELINE).isValid();}
        return usable?PIPELINE:RenderPipelines.GUI_TEXT_INTENSITY;
    }
    /** Native visual verification can distinguish real smooth rendering from fallback. */
    public static String diagnostics(){return "smooth-font requests="+requests+", checked="+checked+", usable="+usable+", observed="+observed;}
}
