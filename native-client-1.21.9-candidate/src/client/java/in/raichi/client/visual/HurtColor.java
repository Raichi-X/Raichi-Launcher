package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
public final class HurtColor {
    private HurtColor(){ }
    public static boolean active(LivingEntityRenderState state){return state.hasRedOverlay&&!state.isInvisibleToPlayer&&state instanceof HurtColorState scope&&scope.raichi$hurtColorScope()&&RaichiClient.effectiveEnabled("hurt_color")&&RaichiClient.CONFIG.hurtColorAmount>0;}
}
