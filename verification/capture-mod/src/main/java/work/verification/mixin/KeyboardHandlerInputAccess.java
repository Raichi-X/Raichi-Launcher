package work.verification.mixin;
import net.minecraft.client.KeyboardHandler;
import net.minecraft.client.input.KeyEvent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;
/** Verification-only mapped access to the original callback; adds no key interception. */
@Mixin(KeyboardHandler.class)
public interface KeyboardHandlerInputAccess {
    @Invoker("keyPress") void raichi$originalKeyPress(long window,int action,KeyEvent event);
}
