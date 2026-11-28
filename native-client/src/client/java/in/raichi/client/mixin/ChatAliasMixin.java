package in.raichi.client.mixin;

import in.raichi.client.tools.ChatTools;
import net.minecraft.client.multiplayer.ClientPacketListener;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

@Mixin(ClientPacketListener.class)
public abstract class ChatAliasMixin {
    @ModifyVariable(method="sendChat",at=@At("HEAD"),argsOnly=true)
    private String raichi$alias(String original){return ChatTools.outgoing(original);}
    @ModifyVariable(method="sendCommand",at=@At("HEAD"),argsOnly=true)
    private String raichi$commandAlias(String original){return ChatTools.command(original);}
}
