package in.raichi.client.mixin;

import com.mojang.blaze3d.textures.GpuSampler;
import net.minecraft.client.renderer.texture.AbstractTexture;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Only Studio's own vector/shape textures opt into filtered sampling. */
@Mixin(AbstractTexture.class)
public interface StudioTextureAccess {
    @Accessor("sampler") void raichi$setSampler(GpuSampler sampler);
}
