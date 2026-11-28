package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(Level.class)
public abstract class WeatherAppearanceMixin {
    private boolean raichi$active(){return (Object)this instanceof net.minecraft.client.multiplayer.ClientLevel&&RaichiClient.effectiveEnabled("world_visuals")&&!RaichiClient.CONFIG.worldWeather.equals("SERVER");}
    @ModifyReturnValue(method="getRainLevel",at=@At("RETURN"))
    private float raichi$rain(float original){return raichi$active()?RaichiClient.CONFIG.worldWeather.equals("CLEAR")?0:1:original;}
    @ModifyReturnValue(method="getThunderLevel",at=@At("RETURN"))
    private float raichi$thunder(float original){return raichi$active()?RaichiClient.CONFIG.worldWeather.equals("THUNDER")?1:0:original;}
}
