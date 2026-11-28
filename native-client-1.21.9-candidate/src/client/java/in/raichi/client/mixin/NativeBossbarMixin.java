package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.client.gui.components.BossHealthOverlay;
import net.minecraft.client.gui.components.LerpingBossEvent;
import net.minecraft.client.gui.GuiGraphics;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Final;
import java.util.Map;
import java.util.UUID;

@Mixin(BossHealthOverlay.class)
public abstract class NativeBossbarMixin {
    @Shadow @Final Map<UUID,LerpingBossEvent> events;
    @WrapMethod(method="render")
    private void raichi$position(GuiGraphics g,Operation<Void> original){NativeHudPresentation.renderBossbar(g,events.values(),()->original.call(g));}
}
