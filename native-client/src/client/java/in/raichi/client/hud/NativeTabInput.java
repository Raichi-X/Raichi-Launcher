package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;

/** Own optional toggle state; Minecraft's player-list binding and other key handlers stay intact. */
public final class NativeTabInput {
    private static Object level;
    private static boolean down,open;
    private NativeTabInput() { }
    public static void tick(Minecraft mc){
        boolean held=mc.options.keyPlayerList.isDown();
        if(level!=mc.level||mc.screen!=null||!RaichiClient.presentationEnabled("tab")||!RaichiClient.CONFIG.tabToggleKey){level=mc.level;down=held;open=false;return;}
        if(held&&!down)open=!open;
        down=held;
    }
    public static boolean visible(boolean original){return RaichiClient.presentationEnabled("tab")&&RaichiClient.CONFIG.tabToggleKey?open:original;}
}
