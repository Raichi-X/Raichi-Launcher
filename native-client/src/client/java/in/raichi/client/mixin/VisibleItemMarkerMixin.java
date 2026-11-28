package in.raichi.client.mixin;
import in.raichi.client.visual.VisibleItems;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.client.renderer.culling.Frustum;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(DebugRenderer.class)
public abstract class VisibleItemMarkerMixin {
    @Inject(method="emitGizmos",at=@At("TAIL"))
    private void raichi$markers(Frustum frustum,double x,double y,double z,float partial,CallbackInfo ci){VisibleItems.emit(frustum,x,y,z);}
}
