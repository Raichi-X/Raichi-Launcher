package in.raichi.client.compat;

import java.util.Set;

/** Conservative ownership rules: unknown screens and controls belong to their author. */
public final class InterfaceOwnership {
    private InterfaceOwnership() { }
    private static final Set<String> NATIVE_SCREENS = Set.of(
        "net.minecraft.client.gui.screens.TitleScreen",
        "net.minecraft.client.gui.screens.PauseScreen",
        "net.minecraft.client.gui.screens.worldselection.SelectWorldScreen",
        "net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen",
        "net.minecraft.client.gui.screens.options.OptionsScreen");
    private static final Set<String> NATIVE_LABELS = Set.of(
        "menu.singleplayer", "menu.multiplayer", "menu.online", "menu.options",
        "menu.quit", "menu.returnToGame", "menu.returnToMenu", "menu.disconnect",
        "menu.reportBugs", "menu.shareToLan", "menu.sendFeedback",
        "selectWorld.select", "selectWorld.create", "selectWorld.edit",
        "selectWorld.delete", "selectWorld.recreate", "selectWorld.back",
        "selectServer.select", "selectServer.direct", "selectServer.add",
        "selectServer.edit", "selectServer.delete", "selectServer.refresh",
        "options.video", "options.controls", "options.sounds", "options.language",
        "options.resourcepack", "options.accessibility", "options.chat.title",
        "options.skinCustomisation", "options.mouse_settings", "gui.done", "gui.cancel",
        "gui.advancements", "gui.stats", "menu.advancements", "menu.statistics",
        "modmenu.title", "modmenu.menuTitle", "modmenu.mods", "menu.mods",
        "replaymod.gui.startrecording", "replaymod.gui.stoprecording",
        "replaymod.gui.pauserecording", "replaymod.gui.resumerecording");
    public static boolean ownsScreen(String name) {
        return name != null && name.startsWith("in.raichi.client.ui.");
    }
    public static boolean mayStyleNativeButton(boolean optIn, String screen, String widget, String label) {
        return optIn && NATIVE_SCREENS.contains(screen == null ? "" : screen)
            && "net.minecraft.client.gui.components.Button$Plain".equals(widget)
            && NATIVE_LABELS.contains(label == null ? "" : label);
    }
}
