package in.raichi.client.mixin;
import com.mojang.blaze3d.vertex.PoseStack;
import in.raichi.client.visual.VisibleItems;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.client.renderer.culling.Frustum;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(DebugRenderer.class)
public abstract class VisibleItemMarkerMixin {
    @Inject(method="render",at=@At("TAIL"))
    private void raichi$markers(PoseStack poses,Frustum frustum,MultiBufferSource.BufferSource buffers,double x,double y,double z,boolean renderedLate,CallbackInfo ci){
        if(!renderedLate)VisibleItems.emit(poses,buffers,frustum,x,y,z);
    }
}
