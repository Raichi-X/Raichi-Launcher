package in.raichi.client.mixin;
import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import in.raichi.client.hud.NamePrivacy;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.PlayerTabOverlay;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
@Mixin(PlayerTabOverlay.class)
public abstract class NamePrivacyMixin {
    @ModifyReturnValue(method="getNameForDisplay",at=@At("RETURN"))
    private Component raichi$private(Component original,PlayerInfo info){var player=Minecraft.getInstance().player;return NamePrivacy.label(original,player!=null&&info.getProfile().id().equals(player.getUUID()),true);}
}
