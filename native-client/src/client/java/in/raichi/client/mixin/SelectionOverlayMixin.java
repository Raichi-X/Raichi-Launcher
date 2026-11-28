package in.raichi.client.mixin;
import in.raichi.client.tools.SelectionTools;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.client.renderer.culling.Frustum;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(DebugRenderer.class)
public abstract class SelectionOverlayMixin {
    @Inject(method="emitGizmos",at=@At("TAIL"))
    private void raichi$selection(Frustum frustum,double x,double y,double z,float partial,CallbackInfo ci){
        for(var box:SelectionTools.boxes(x,y,z))if(frustum.isVisible(box.bounds())){var style=box.selection()&&SelectionTools.selectionFillEnabled()?net.minecraft.gizmos.GizmoStyle.strokeAndFill(box.color(),1.25F,SelectionTools.selectionFillColor()):net.minecraft.gizmos.GizmoStyle.stroke(box.color());net.minecraft.gizmos.Gizmos.cuboid(box.bounds(),style);}
        for(var line:SelectionTools.lines(x,y,z))if(frustum.isVisible(line.bounds()))net.minecraft.gizmos.Gizmos.line(line.from(),line.to(),line.color());
    }
}
