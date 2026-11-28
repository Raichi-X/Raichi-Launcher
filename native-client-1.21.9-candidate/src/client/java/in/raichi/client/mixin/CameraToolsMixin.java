package in.raichi.client.mixin;

import in.raichi.client.tools.CameraTools;
import net.minecraft.client.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.ModifyArgs;
import org.spongepowered.asm.mixin.injection.invoke.arg.Args;

@Mixin(Camera.class)
public abstract class CameraToolsMixin {
    @ModifyVariable(method="setup",at=@At("HEAD"),argsOnly=true,ordinal=0)
    private boolean raichi$detached(boolean original){return CameraTools.free()||CameraTools.snap()||original;}
    @ModifyVariable(method="setup",at=@At("HEAD"),argsOnly=true,ordinal=1)
    private boolean raichi$front(boolean original){return CameraTools.free()||CameraTools.snap()?false:original;}
    // Only the first rotation establishes camera orientation; later calls perform
    // native front-view/sleeping transforms and must not receive the offset twice.
    @ModifyArgs(method="setup",at=@At(value="INVOKE",target="Lnet/minecraft/client/Camera;setRotation(FF)V",ordinal=0))
    private void raichi$angles(Args args){adjust(args);}
    @ModifyArgs(method="setup",at=@At(value="INVOKE",target="Lnet/minecraft/client/Camera;setRotation(FF)V",ordinal=1))
    private void raichi$ordinaryAngles(Args args){adjust(args);}
    private static void adjust(Args args){args.set(0,CameraTools.yaw(args.get(0)));args.set(1,CameraTools.pitch(args.get(1)));}
}
