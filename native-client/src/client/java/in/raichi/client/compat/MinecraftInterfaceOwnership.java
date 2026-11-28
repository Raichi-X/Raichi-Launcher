package in.raichi.client.compat;

import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.worldselection.SelectWorldScreen;
import net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen;
import net.minecraft.client.gui.screens.options.OptionsScreen;

/** Class references are remapped by Fabric; literal Minecraft class names are not. */
public final class MinecraftInterfaceOwnership {
    private MinecraftInterfaceOwnership() { }
    public static boolean mayStyleNativeScreen(Screen screen){
        if(screen==null)return false;
        if(!nativeScreen(screen.getClass()).isEmpty())return true;
        String type=screen.getClass().getName();
        return !type.startsWith("net.minecraft.")&&!type.startsWith("in.raichi.")
            &&!(screen instanceof net.minecraft.client.gui.screens.inventory.AbstractContainerScreen<?>);
    }
    public static boolean mayStyleNativeSlider(Screen screen,AbstractWidget widget){
        return mayStyleNativeScreen(screen)&&widget!=null&&widget.getClass().getNestHost()==net.minecraft.client.OptionInstance.class;
    }

    public static boolean mayStyleNativeButton(boolean optIn, Screen screen, AbstractWidget widget, String label) {
        if (!optIn || screen == null || widget == null) return false;
        // Unknown screen subclasses and buttons keep their author's own rendering.
        Class<?> type = widget.getClass();
        // Mod Menu's native menu button is a Button subclass. Styling its surface
        // leaves its callback, count, tooltip and badge under Mod Menu's control.
        boolean integratedMenuEntry=type.getName().equals("com.terraformersmc.modmenu.gui.widget.ModMenuButtonWidget");
        boolean nativeButton=widget instanceof net.minecraft.client.gui.components.AbstractButton;
        if(!nativeButton&&!integratedMenuEntry)return false;
        // A native key-rebind button has a literal key name; Mod Menu may assemble
        // its translated count as siblings. Neither requires replacing its content.
        return nativeButton||integratedMenuEntry;
    }

    private static String nativeScreen(Class<?> type) {
        if (type == TitleScreen.class) return "net.minecraft.client.gui.screens.TitleScreen";
        if (type == PauseScreen.class) return "net.minecraft.client.gui.screens.PauseScreen";
        if (type == SelectWorldScreen.class) return "net.minecraft.client.gui.screens.worldselection.SelectWorldScreen";
        if (type == JoinMultiplayerScreen.class) return "net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen";
        if (type == OptionsScreen.class) return "net.minecraft.client.gui.screens.options.OptionsScreen";
        if(java.util.Set.of(
            net.minecraft.client.gui.screens.options.controls.ControlsScreen.class,
            net.minecraft.client.gui.screens.options.controls.KeyBindsScreen.class,
            net.minecraft.client.gui.screens.options.MouseSettingsScreen.class,
            net.minecraft.client.gui.screens.options.VideoSettingsScreen.class,
            net.minecraft.client.gui.screens.options.SoundOptionsScreen.class,
            net.minecraft.client.gui.screens.options.ChatOptionsScreen.class,
            net.minecraft.client.gui.screens.options.AccessibilityOptionsScreen.class,
            net.minecraft.client.gui.screens.options.SkinCustomizationScreen.class,
            net.minecraft.client.gui.screens.options.LanguageSelectScreen.class,
            net.minecraft.client.gui.screens.options.OnlineOptionsScreen.class,
            net.minecraft.client.gui.screens.options.FontOptionsScreen.class,
            net.minecraft.client.gui.screens.packs.PackSelectionScreen.class,
            net.minecraft.client.gui.screens.DirectJoinServerScreen.class,
            net.minecraft.client.gui.screens.ManageServerScreen.class,
            net.minecraft.client.gui.screens.DisconnectedScreen.class,
            net.minecraft.client.gui.screens.BackupConfirmScreen.class,
            net.minecraft.client.gui.screens.worldselection.EditWorldScreen.class,
            net.minecraft.client.gui.screens.worldselection.CreateWorldScreen.class,
            net.minecraft.client.gui.screens.ConfirmScreen.class,
            net.minecraft.client.gui.screens.ConfirmLinkScreen.class,
            net.minecraft.client.gui.screens.AlertScreen.class).contains(type))return "net.minecraft.client.gui.screens.options.OptionsScreen";
        return "";
    }
}
