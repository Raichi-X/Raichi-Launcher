package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import in.raichi.client.tools.TooltipScrolling;
import net.minecraft.client.MouseHandler;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
@Mixin(MouseHandler.class)
public abstract class TooltipWheelMixin {
    @WrapOperation(method="onScroll",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/screens/Screen;mouseScrolled(DDDD)Z"))
    private boolean raichi$tooltipScroll(Screen screen,double x,double y,double horizontal,double vertical,Operation<Boolean> original){return TooltipScrolling.scroll(screen,x,y,vertical)||original.call(screen,x,y,horizontal,vertical);}
}
