package in.raichi.client.mixin;
import net.minecraft.network.chat.Style;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;
/** Identify Raichi's own outline fonts from the older native glyph's actual style. */
@Mixin(targets="net.minecraft.client.gui.font.glyphs.BakedSheetGlyph$GlyphInstance")
public interface LegacyGlyphStyleAccess {
    @Accessor("style") Style raichi$glyphStyle();
}
