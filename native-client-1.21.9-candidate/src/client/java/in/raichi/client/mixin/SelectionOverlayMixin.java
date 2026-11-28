package in.raichi.client.mixin;
import com.mojang.blaze3d.vertex.PoseStack;
import in.raichi.client.tools.SelectionTools;
import in.raichi.client.visual.LegacyWorldLines;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(DebugRenderer.class)
public abstract class SelectionOverlayMixin {
    @Inject(method="render",at=@At("TAIL"))
    private void raichi$selection(PoseStack poses,Frustum frustum,MultiBufferSource.BufferSource buffers,double x,double y,double z,boolean renderedLate,CallbackInfo ci){
        if(renderedLate)return;
        var camera=new Vec3(x,y,z);
        for(var box:SelectionTools.boxes(x,y,z))if(frustum.isVisible(box.bounds())){
            boolean filled=box.selection()&&SelectionTools.selectionFillEnabled();
            LegacyWorldLines.box(poses,buffers,box.bounds(),camera,box.color(),filled?1.25:1,filled?SelectionTools.selectionFillColor():0);
        }
        for(var line:SelectionTools.lines(x,y,z))if(frustum.isVisible(line.bounds()))
            LegacyWorldLines.line(poses,buffers,line.from(),line.to(),camera,line.color(),1);
    }
}
