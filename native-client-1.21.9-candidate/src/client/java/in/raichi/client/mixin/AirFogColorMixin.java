package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Camera;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.fog.environment.AirBasedFogEnvironment;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Override only atmospheric base color; water, lava and native effect-darkness paths remain native. */
@Mixin(AirBasedFogEnvironment.class)
public abstract class AirFogColorMixin {
    @ModifyReturnValue(method="getBaseColor",at=@At("RETURN"))
    private int raichi$fog(int original,ClientLevel level,Camera camera,int distance,float partial){
        return RaichiClient.effectiveEnabled("world_visuals")&&RaichiClient.CONFIG.worldFogOverride?(original&0xFF000000)|(RaichiClient.CONFIG.worldFogArgb&0xFFFFFF):original;
    }
}
