package in.raichi.client.compat;

import in.raichi.client.RaichiClient;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;

/** Optional, click-only handoff to the installed mod's own interface. */
public final class ModMenuBridge {
    private ModMenuBridge() { }
    public static boolean available() { return FabricLoader.getInstance().isModLoaded("modmenu"); }
    /** Public Mod Menu factory only, evaluated after an explicit settings click. */
    public static String openConfiguration(String id, Screen parent) {
        if (!available()) return "Install Mod Menu or use the mod's original settings key";
        try {
            Object result=Class.forName("com.terraformersmc.modmenu.ModMenu")
                .getMethod("getConfigScreen",String.class,Screen.class).invoke(null,id,parent);
            if (result instanceof Screen screen) {
                Minecraft.getInstance().setScreen(screen);return "Opened original settings";
            }
            return "No settings page provided · use the mod's original controls";
        } catch (ReflectiveOperationException | LinkageError | RuntimeException error) {
            RaichiClient.reportError("modmenu-config:"+id,error);
            return "Original settings unavailable · open Mod Menu or Minecraft Controls";
        }
    }
    public static void open(Screen parent) {
        if (!available()) return;
        try {
            Screen screen=(Screen)Class.forName("com.terraformersmc.modmenu.gui.ModsScreen")
                .getConstructor(Screen.class).newInstance(parent);
            Minecraft.getInstance().setScreen(screen);
        } catch (ReflectiveOperationException | LinkageError error) {
            RaichiClient.reportError("modmenu-open",error);
        }
    }
}
