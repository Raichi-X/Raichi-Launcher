package in.raichi.client.mixin;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.NearbyTeam;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
@Mixin(LivingEntityRenderer.class)
public abstract class NearbyTeamNametagMixin {
    @Inject(method="extractRenderState(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/client/renderer/entity/state/LivingEntityRenderState;F)V",at=@At("TAIL"))
    private void raichi$team(LivingEntity entity,LivingEntityRenderState state,float partial,CallbackInfo ci){
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(!RaichiClient.presentationEnabled("team_view")||!c.teamViewNametags||c.cleanCapture||state.nameTag==null||!(entity instanceof Player player)||c.streamerMode&&c.hideCoordinatesInStreamer||!NearbyTeam.matches(mc,player))return;
        var label=in.raichi.client.hud.NamePrivacy.label(state.nameTag,false,false).copy();
        if(c.streamerMode)label=net.minecraft.network.chat.Component.literal("Teammate");
        if(c.teamViewOverrideColor)label.withColor(c.teamViewArgb);
        if(c.teamViewShowDistance)label.append(" · "+Math.round(player.distanceTo(mc.player))+" m");state.nameTag=label;
    }
}
