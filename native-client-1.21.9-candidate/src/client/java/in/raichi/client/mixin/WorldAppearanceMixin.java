package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.DaylightCurve;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
/** Client display colors and lighting only; the server and saved world clock stay intact. */
@Mixin(ClientLevel.class)
public abstract class WorldAppearanceMixin {
    @ModifyReturnValue(method="getSkyColor",at=@At("RETURN"))
    private int raichi$sky(int original,Vec3 position,float partial){
        return RaichiClient.effectiveEnabled("world_visuals")&&RaichiClient.CONFIG.worldSkyOverride?(original&0xFF000000)|(RaichiClient.CONFIG.worldSkyArgb&0xFFFFFF):original;
    }
    @ModifyReturnValue(method="getSkyDarken(F)F",at=@At("RETURN"))
    private float raichi$daylight(float original,float partial){
        var c=RaichiClient.CONFIG;var level=(ClientLevel)(Object)this;
        if(!RaichiClient.effectiveEnabled("world_visuals")||!c.worldTimeOverride||!c.worldTimeLighting||!level.dimensionType().hasSkyLight())return original;
        return DaylightCurve.factor(c.worldVisualTime,level.getRainLevel(partial),level.getThunderLevel(partial));
    }
}
