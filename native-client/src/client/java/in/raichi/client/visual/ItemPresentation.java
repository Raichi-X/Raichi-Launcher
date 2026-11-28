package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.core.component.DataComponents;
import net.minecraft.world.item.*;
/** Rendering copies only; original inventory components never receive presentation flags. */
public final class ItemPresentation {
    private ItemPresentation(){}
    public static ItemStack rendered(ItemStack original){if(original.isEmpty()||!RaichiClient.presentationEnabled("shiny_potions")||!(original.is(Items.POTION)||original.is(Items.SPLASH_POTION)||original.is(Items.LINGERING_POTION)))return original;
        var copy=original.copy();copy.set(DataComponents.ENCHANTMENT_GLINT_OVERRIDE,RaichiClient.CONFIG.shinyPotionGlint);return copy;
    }
    public static ItemDisplayContext context(ItemDisplayContext original){return original==ItemDisplayContext.GROUND&&RaichiClient.presentationEnabled("flat_items")?ItemDisplayContext.GUI:original;}
}
