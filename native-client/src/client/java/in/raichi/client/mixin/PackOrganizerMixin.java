package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.tools.PackOrganizer;
import net.minecraft.client.gui.screens.packs.PackSelectionModel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import java.util.stream.Stream;
@Mixin(PackSelectionModel.class)
public abstract class PackOrganizerMixin {
    @ModifyReturnValue(method="getUnselected",at=@At("RETURN"))
    private Stream<PackSelectionModel.Entry> raichi$available(Stream<PackSelectionModel.Entry> original){return PackOrganizer.available(original);}
}
