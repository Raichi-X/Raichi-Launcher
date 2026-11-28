package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.visual.HitboxAppearance;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.debug.EntityHitboxDebugRenderer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.Vec3;
import net.minecraft.gizmos.GizmoStyle;
import net.minecraft.gizmos.GizmoProperties;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Native F3+B emission; keep depth, culling, interpolation and extra native boxes. */
@Mixin(EntityHitboxDebugRenderer.class)
public abstract class HitboxAppearanceMixin {
    @WrapMethod(method="showHitboxes")
    private void raichi$scope(Entity entity,float partialTick,boolean server,Operation<Void> original){if(server||!RaichiClient.effectiveEnabled("hitboxes")){original.call(entity,partialTick,server);return;}HitboxAppearance.scope(entity,server,()->original.call(entity,partialTick,server));}
    @WrapOperation(method="showHitboxes",at=@At(value="INVOKE",target="Lnet/minecraft/gizmos/GizmoStyle;stroke(I)Lnet/minecraft/gizmos/GizmoStyle;",ordinal=0))
    private GizmoStyle raichi$body(int color,Operation<GizmoStyle> original){var nativeStyle=original.call(HitboxAppearance.bodyColor(color));return HitboxAppearance.ownsScope()?new GizmoStyle(nativeStyle.stroke(),HitboxAppearance.width(nativeStyle.strokeWidth()),nativeStyle.fill()):nativeStyle;}
    @WrapOperation(method="showHitboxes",at=@At(value="INVOKE",target="Lnet/minecraft/gizmos/Gizmos;arrow(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;I)Lnet/minecraft/gizmos/GizmoProperties;",ordinal=0))
    private GizmoProperties raichi$look(Vec3 from,Vec3 to,int color,Operation<GizmoProperties> original){return original.call(from,to,HitboxAppearance.lookVector()?color:0);}
}
