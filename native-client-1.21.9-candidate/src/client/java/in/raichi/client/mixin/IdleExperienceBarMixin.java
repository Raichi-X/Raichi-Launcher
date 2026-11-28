package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.tools.IdleHudController;
import in.raichi.client.tools.IdleHudPolicy.Group;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.contextualbar.ExperienceBarRenderer;
import org.spongepowered.asm.mixin.Mixin;

/** XP only; the native locator and mount-jump renderers keep their own controls. */
@Mixin(ExperienceBarRenderer.class)
public abstract class IdleExperienceBarMixin {
    @WrapMethod(method="renderBackground")
    private void raichi$idleExperienceBackground(GuiGraphics g,DeltaTracker tracker,Operation<Void> original){IdleHudController.render(g,Group.HOTBAR_XP,g.guiHeight()-34,g.guiHeight()-22,()->original.call(g,tracker));}
    @WrapMethod(method="render")
    private void raichi$idleExperience(GuiGraphics g,DeltaTracker tracker,Operation<Void> original){IdleHudController.render(g,Group.HOTBAR_XP,g.guiHeight()-34,g.guiHeight()-22,()->original.call(g,tracker));}
}
