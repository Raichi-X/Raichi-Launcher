package in.raichi.client.mixin;
import in.raichi.client.hud.ClientHudTelemetry;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(MultiPlayerGameMode.class)
public abstract class CombatTelemetryMixin {
    @Inject(method="attack",at=@At("TAIL"))
    private void raichi$observeAttack(Player player,Entity target,CallbackInfo ci){in.raichi.client.RaichiClient.HUD_TELEMETRY.attack(player,target);}
    @Inject(method="attack",at=@At("HEAD"))
    private void raichi$healthBefore(Player player,Entity target,CallbackInfo ci){in.raichi.client.visual.AttackFeedback.attack(player,target);}
}
