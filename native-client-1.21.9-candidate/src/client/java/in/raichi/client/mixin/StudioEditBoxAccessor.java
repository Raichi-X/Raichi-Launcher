package in.raichi.client.mixin;
import net.minecraft.client.gui.components.EditBox;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Read native editing state; presentation changes are scoped to StudioEditBox. */
@Mixin(EditBox.class)
public interface StudioEditBoxAccessor {
    @Accessor("displayPos") int raichi$displayPos();
    @Accessor("displayPos") void raichi$displayPos(int value);
    @Accessor("highlightPos") int raichi$highlightPos();
    @Accessor("isEditable") boolean raichi$editable();
    @Accessor("textColor") int raichi$textColor();
    @Accessor("textColorUneditable") int raichi$inactiveColor();
}
