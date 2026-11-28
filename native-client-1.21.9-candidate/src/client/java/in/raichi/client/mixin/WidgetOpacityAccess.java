package in.raichi.client.mixin;
import net.minecraft.client.gui.components.AbstractWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;
/** Read the actual native widget opacity before 1.21.11 added its public getter. */
@Mixin(AbstractWidget.class)
public interface WidgetOpacityAccess {
    @Accessor("alpha") float raichi$widgetAlpha();
}
