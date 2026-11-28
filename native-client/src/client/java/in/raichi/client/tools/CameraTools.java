package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.util.Mth;

/** Render-camera state only. Never changes player rotation, movement, or packets. */
public final class CameraTools {
    private static Object owner;
    private static boolean previous;
    private static float yaw,pitch;
    private CameraTools() { }
    private static boolean requested(String id){
        if(!RaichiClient.effectiveEnabled(id))return false;
        if(!RaichiClient.CONFIG.keyModes.getOrDefault(id,"HOLD").equals("HOLD"))return true;
        var key=RaichiClient.MODULE_KEYBINDS.get(id);return key!=null&&key.isDown();
    }
    public static boolean free(){var mc=Minecraft.getInstance();return mc.player!=null&&mc.getCameraEntity()==mc.player&&!mc.player.isSleeping()&&mc.screen==null&&requested("freelook");}
    public static boolean snap(){var mc=Minecraft.getInstance();return !free()&&mc.player!=null&&mc.getCameraEntity()==mc.player&&!mc.player.isSleeping()&&mc.screen==null&&requested("snaplook");}
    public static void tick(Minecraft mc){
        boolean active=free();
        if(owner!=mc.player||active&&!previous){owner=mc.player;if(mc.player!=null){yaw=mc.player.getYRot();pitch=mc.player.getXRot();}}
        previous=active;
    }
    public static boolean turn(double x,double y){
        if(!free())return false;
        var mc=Minecraft.getInstance();if(owner!=mc.player||!previous)tick(mc);
        yaw=Mth.wrapDegrees(yaw+(float)x*.15f);pitch=Mth.clamp(pitch+(float)y*.15f,-90,90);return true;
    }
    public static float yaw(float original){return free()?yaw:snap()?original+(float)RaichiClient.CONFIG.snaplookYaw:original;}
    public static float pitch(float original){return free()?pitch:snap()?Mth.clamp(original+(float)RaichiClient.CONFIG.snaplookPitch,-90,90):original;}
}
