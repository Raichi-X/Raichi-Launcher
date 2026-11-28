package work.verification;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
/** Dev-only observation of arguments actually submitted to the original model collector. */
public final class HurtColorObservation {
    public static double x,z;public static boolean watching;public static long calls;public static int color,overlay;
    private HurtColorObservation(){ }
    public static void submitted(Object state,int actualOverlay,int actualColor){if(watching&&state instanceof LivingEntityRenderState living&&Math.abs(living.x-x)<.01&&Math.abs(living.z-z)<.01){calls++;color=actualColor;overlay=actualOverlay;}}
}
