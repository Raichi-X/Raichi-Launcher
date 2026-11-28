package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.world.scores.PlayerScoreEntry;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

@Mixin(PlayerScoreEntry.class)
public abstract class ScoreNumberMixin {
    @ModifyReturnValue(method="formatValue",at=@At("RETURN"))
    private MutableComponent raichi$number(MutableComponent original){return NativeHudPresentation.scopeId().equals("scoreboard")&&!in.raichi.client.RaichiClient.CONFIG.scoreboardNumbers?Component.empty():original;}
}
