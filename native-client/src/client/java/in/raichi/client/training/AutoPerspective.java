package in.raichi.client.training;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.CameraType;

/** Explicit local camera comfort. Manual perspective changes relinquish ownership. */
public final class AutoPerspective {
    private static final AutoPerspectivePolicy POLICY=new AutoPerspectivePolicy();
    private AutoPerspective(){ }
    public static void tick(Minecraft mc){
        if(mc.options==null)return;
        var c=RaichiClient.CONFIG;var p=mc.player;
        boolean ready=p!=null&&mc.level!=null&&p.isAlive()&&!p.isSleeping()&&mc.getCameraEntity()==p;
        boolean requested=ready&&RaichiClient.effectiveEnabled("auto_perspective")&&mc.screen==null&&
            (c.autoPerspectiveGliding&&p.isFallFlying()||c.autoPerspectiveRiding&&p.isPassenger()||c.autoPerspectiveSwimming&&p.isSwimming());
        String next=POLICY.update(mc.level,mc.options.getCameraType().name(),requested,c.autoPerspectiveTarget);
        if(next!=null)mc.options.setCameraType(CameraType.valueOf(next));
    }
}
