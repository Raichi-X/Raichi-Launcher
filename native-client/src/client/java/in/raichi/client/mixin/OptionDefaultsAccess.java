package in.raichi.client.mixin;
import net.minecraft.client.OptionInstance;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Reads the default actually constructed by Minecraft, including mod overrides. */
@Mixin(OptionInstance.class)
public interface OptionDefaultsAccess<T> {
    @Accessor("initialValue") T raichi$initialValue();
}
