package in.raichi.client.mixin;

import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.textures.FilterMode;
import net.minecraft.client.gui.font.TextRenderable;
import net.minecraft.client.gui.render.TextureSetup;
import net.minecraft.client.gui.render.state.GlyphRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Inter is an oversampled outline font; nearest-neighbor sampling tears its edges. */
@Mixin(GlyphRenderState.class)
public abstract class SmoothFontMixin {
    @Shadow public abstract TextRenderable renderable();
    @org.spongepowered.asm.mixin.Unique
    private boolean raichi$outlineAtlas(){
        in.raichi.client.ui.StudioFontPipeline.observe(renderable());
        // 1.21.11 shares glyph stitchers across fonts. The atlas label therefore
        // belongs to Minecraft, even when this glyph uses our Inter family.
        if(!(renderable() instanceof in.raichi.client.mixin.LegacyGlyphStyleAccess styled))return false;
        return renderable().textureView().texture().getFormat()==com.mojang.blaze3d.textures.TextureFormat.RED8
            &&styled.raichi$glyphStyle().getFont() instanceof net.minecraft.network.chat.FontDescription.Resource font
            &&font.id().getNamespace().equals("raichi");
    }
    @Inject(method="pipeline",at=@At("HEAD"),cancellable=true)
    private void raichi$coveragePipeline(CallbackInfoReturnable<com.mojang.blaze3d.pipeline.RenderPipeline> callback){
        if(raichi$outlineAtlas()&&renderable().textureView().texture().getFormat()==com.mojang.blaze3d.textures.TextureFormat.RED8)
            callback.setReturnValue(in.raichi.client.ui.StudioFontPipeline.get());
    }
    @Inject(method = "textureSetup", at = @At("HEAD"), cancellable = true)
    private void raichi$smoothFont(CallbackInfoReturnable<TextureSetup> callback) {
        var view = renderable().textureView();
        if (raichi$outlineAtlas())
        {
            view.texture().setTextureFilter(FilterMode.LINEAR,false);
            callback.setReturnValue(TextureSetup.singleTextureWithLightmap(view));
        }
    }
}
