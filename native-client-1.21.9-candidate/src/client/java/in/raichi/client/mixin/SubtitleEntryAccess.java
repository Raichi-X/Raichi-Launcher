package in.raichi.client.mixin;
import net.minecraft.network.chat.Component;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;
@Mixin(targets="net.minecraft.client.gui.components.SubtitleOverlay$Subtitle")
public interface SubtitleEntryAccess {
 @Invoker("getText") Component raichi$text();
 @Invoker("isAudibleFrom") boolean raichi$audible(Vec3 position);
 @Invoker("isStillActive") boolean raichi$active();
}
