package in.raichi.client.mixin;

import net.minecraft.client.gui.components.AbstractScrollArea;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;
import org.spongepowered.asm.mixin.gen.Invoker;

@Mixin(AbstractScrollArea.class)
public interface NativeScrollPointerAccessor {
    @Invoker("isOverScrollbar") boolean raichi$isOverScrollbar(double x,double y);
    @Accessor("scrolling") boolean raichi$isScrolling();
}
