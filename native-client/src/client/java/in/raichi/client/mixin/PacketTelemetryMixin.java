package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientPacketListener;
import net.minecraft.network.protocol.game.ClientboundDamageEventPacket;
import net.minecraft.network.protocol.game.ClientboundEntityEventPacket;
import net.minecraft.network.protocol.game.ClientboundSetTimePacket;
import net.minecraft.network.protocol.game.ClientboundTickingStatePacket;
import net.minecraft.network.protocol.game.ClientboundTickingStepPacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(ClientPacketListener.class)
public abstract class PacketTelemetryMixin {
    @Inject(method="handleSetTime",at=@At("TAIL"))
    private void raichi$observeTime(ClientboundSetTimePacket packet,CallbackInfo ci){in.raichi.client.network.ServerTickTelemetry.time((ClientPacketListener)(Object)this,packet);}
    @Inject(method="handleTickingState",at=@At("TAIL"))
    private void raichi$observeTickState(ClientboundTickingStatePacket packet,CallbackInfo ci){in.raichi.client.network.ServerTickTelemetry.state((ClientPacketListener)(Object)this,packet);}
    @Inject(method="handleTickingStep",at=@At("TAIL"))
    private void raichi$observeTickStep(ClientboundTickingStepPacket packet,CallbackInfo ci){in.raichi.client.network.ServerTickTelemetry.step((ClientPacketListener)(Object)this,packet);}
    @Inject(method="handleDamageEvent",at=@At("TAIL"))
    private void raichi$observeDamage(ClientboundDamageEventPacket packet,CallbackInfo ci){RaichiClient.HUD_TELEMETRY.damaged(packet.entityId(),packet.sourceCauseId());in.raichi.client.training.MovementTraining.damaged(packet.entityId(),packet.sourceCauseId());in.raichi.client.visual.AttackFeedback.damaged(packet.entityId(),packet.sourceCauseId());}
    @Inject(method="handleEntityEvent",at=@At("TAIL"))
    private void raichi$observeEntityEvent(ClientboundEntityEventPacket packet,CallbackInfo ci){var mc=Minecraft.getInstance();if(mc.level!=null){if(packet.getEventId()==35)RaichiClient.HUD_TELEMETRY.totem(packet.getEntity(mc.level));if(packet.getEventId()==3)in.raichi.client.visual.AttackFeedback.death(packet.getEntity(mc.level));}}
}
