package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.RaichiClient;
import net.minecraft.world.attribute.EnvironmentAttribute;
import net.minecraft.world.attribute.EnvironmentAttributeProbe;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;

/** Camera probe colors/angles; never writes server/world time or biome data. */
@Mixin(EnvironmentAttributeProbe.class)
public abstract class WorldAppearanceMixin {
    @Shadow Level level;
    @ModifyReturnValue(method="getValue",at=@At("RETURN"))
    private Object raichi$visual(Object original,EnvironmentAttribute<?> attribute,float partial){
        if(!(level instanceof net.minecraft.client.multiplayer.ClientLevel)||!RaichiClient.effectiveEnabled("world_visuals"))return original;
        var c=RaichiClient.CONFIG;
        if(c.worldTimeOverride&&c.worldTimeLighting&&attribute==EnvironmentAttributes.SKY_LIGHT_FACTOR){if(!level.dimensionType().hasSkyLight())return original;float rain=c.worldWeather.equals("CLEAR")?0:c.worldWeather.equals("SERVER")?level.getRainLevel(partial):1;float thunder=c.worldWeather.equals("THUNDER")?1:c.worldWeather.equals("SERVER")?level.getThunderLevel(partial):0;return in.raichi.client.visual.DaylightCurve.factor(c.worldVisualTime,rain,thunder);}
        if(c.worldSkyOverride&&attribute==EnvironmentAttributes.SKY_COLOR)return c.worldSkyArgb&0xFFFFFF;
        if(c.worldFogOverride&&attribute==EnvironmentAttributes.FOG_COLOR)return c.worldFogArgb&0xFFFFFF;
        if(c.worldTimeOverride&&(attribute==EnvironmentAttributes.SUN_ANGLE||attribute==EnvironmentAttributes.MOON_ANGLE)){
            double t=c.worldVisualTime/24000.0-.25;t-=Math.floor(t);
            // Vanilla celestial-angle easing, expressed in degrees.
            double smooth=1-(Math.cos(t*Math.PI)+1)/2;
            float sun=(float)((t+(smooth-t)/3)*360);
            // 1.21.11 renders each body at its own supplied angle; the moon
            // no longer gets an implicit 180-degree rotation in the renderer.
            return attribute==EnvironmentAttributes.MOON_ANGLE?(sun+180)%360:sun;
        }
        return original;
    }
}
