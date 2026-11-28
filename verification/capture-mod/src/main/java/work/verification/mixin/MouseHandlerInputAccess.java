package work.verification.mixin;
import net.minecraft.client.MouseHandler;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;
/** Test-only input at this owned game's original mouse callback. */
@Mixin(MouseHandler.class)
public interface MouseHandlerInputAccess {
    @Invoker("onMove") void raichi$fixtureMove(long window,double x,double y);
}
