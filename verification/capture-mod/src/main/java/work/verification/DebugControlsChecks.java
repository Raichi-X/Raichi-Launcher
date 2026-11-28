package work.verification;

import com.mojang.blaze3d.platform.InputConstants;
import in.raichi.client.RaichiClient;
import in.raichi.client.debug.DebugControls;
import in.raichi.client.ui.StudioBindingsScreen;
import work.verification.mixin.KeyboardHandlerInputAccess;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.ChatScreen;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.input.KeyEvent;
import org.lwjgl.glfw.GLFW;
import java.nio.file.Files;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.BiConsumer;

/** Calls actual registered mappings, native chart APIs and native Studio screen input. */
final class DebugControlsChecks {
    private static boolean saved,enabled,defaultPie,visible,pie,graph,network;
    private static final Map<String,InputConstants.Key> keys=new LinkedHashMap<>();
    static void beforeWorld(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        if(!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))||mc.level!=null)throw new AssertionError("Debug controls must start at the marked title screen");
        var c=RaichiClient.CONFIG;enabled=c.enabled("compact_debug");defaultPie=c.compactDebugDefaultPie;visible=mc.debugEntries.isOverlayVisible();mc.debugEntries.setOverlayVisible(true);pie=mc.getDebugOverlay().showProfilerChart();graph=mc.getDebugOverlay().showFpsCharts();network=mc.getDebugOverlay().showNetworkCharts();mc.debugEntries.setOverlayVisible(visible);saved=true;
        check.accept(DebugControls.bindings().size()==3,"Three distinct optional debug actions are registered");
        for(var entry:DebugControls.bindings().entrySet()){keys.put(entry.getKey(),KeyBindingHelper.getBoundKeyOf(entry.getValue()));check.accept(entry.getValue().getDefaultKey().equals(InputConstants.UNKNOWN),"Debug action "+entry.getKey()+" is unbound by default");}
        check.accept(DebugControls.bindings().keySet().stream().allMatch(id->RaichiClient.clientKeyMappings().containsKey(id)),"Debug actions are available in the actual client binding registry");
        c.modules.put("compact_debug",true);c.compactDebugDefaultPie=false;bind("debug_overlay",GLFW.GLFW_KEY_F7);bind("debug_pie",GLFW.GLFW_KEY_F8);bind("debug_graph",GLFW.GLFW_KEY_F10);clear(mc);
        press(mc,"debug_overlay");check.accept(!mc.debugEntries.isOverlayVisible(),"Debug input outside a world is consumed without opening the overlay");
    }
    static void verify(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        if(!saved||mc.level==null||mc.player==null||!mc.hasSingleplayerServer()||!mc.isWindowActive())throw new AssertionError("Active marked generated world required for actual debug controls");
        mc.setScreen(null);clear(mc);var overlay=mc.getDebugOverlay();
        press(mc,"debug_overlay");check.accept(mc.debugEntries.isOverlayVisible()&&!overlay.showProfilerChart(),"Alternate overlay action opens actual debug information without forcing the profiler by default");
        press(mc,"debug_pie");check.accept(overlay.showProfilerChart(),"Alternate profiler action opens the original native pie chart");press(mc,"debug_graph");check.accept(overlay.showFpsCharts()&&overlay.showProfilerChart(),"Alternate graph action retains the independent native profiler");press(mc,"debug_pie");check.accept(!overlay.showProfilerChart()&&overlay.showFpsCharts(),"Profiler can close while the native frame and tick graphs stay open");press(mc,"debug_graph");check.accept(!overlay.showFpsCharts()&&mc.debugEntries.isOverlayVisible(),"Graphs can close while debug information stays open");press(mc,"debug_overlay");check.accept(!mc.debugEntries.isOverlayVisible(),"Alternate overlay action closes actual debug information");
        var mapping=DebugControls.bindings().get("debug_overlay");click(mapping);DebugControls.tick(mc);check.accept(mc.debugEntries.isOverlayVisible(),"An initial native mapping press opens debug information");for(int i=0;i<12;i++){click(mapping);DebugControls.tick(mc);}check.accept(mc.debugEntries.isOverlayVisible(),"Repeated native mapping clicks while held do not toggle repeatedly");mapping.setDown(false);DebugControls.tick(mc);press(mc,"debug_overlay");check.accept(!mc.debugEntries.isOverlayVisible(),"Releasing and pressing again permits the next deliberate action");
        mc.setScreen(new ChatScreen("",false));click(mapping);DebugControls.tick(mc);mc.setScreen(null);click(mapping);DebugControls.tick(mc);check.accept(!mc.debugEntries.isOverlayVisible(),"Chat consumes a held debug action without replaying it after closing");mapping.setDown(false);DebugControls.tick(mc);
        mc.setScreen(new PauseScreen(false));press(mc,"debug_overlay");mc.setScreen(null);DebugControls.tick(mc);check.accept(!mc.debugEntries.isOverlayVisible(),"A debug shortcut queued in a menu does not open after returning to gameplay");
        RaichiClient.CONFIG.modules.put("compact_debug",false);click(mapping);DebugControls.tick(mc);RaichiClient.CONFIG.modules.put("compact_debug",true);click(mapping);DebugControls.tick(mc);check.accept(!mc.debugEntries.isOverlayVisible(),"A held shortcut while the module is disabled is not replayed on enable");mapping.setDown(false);DebugControls.tick(mc);
        RaichiClient.CONFIG.compactDebugDefaultPie=true;press(mc,"debug_overlay");check.accept(overlay.showProfilerChart(),"Opt-in profiler default applies on an alternate overlay opening edge");press(mc,"debug_pie");for(int i=0;i<20;i++)DebugControls.tick(mc);check.accept(!overlay.showProfilerChart(),"Manually closing the profiler is respected while the overlay stays open");press(mc,"debug_overlay");mc.debugEntries.toggleDebugOverlay();DebugControls.tick(mc);check.accept(overlay.showProfilerChart(),"Opt-in profiler default also observes an original native overlay opening");
        RaichiClient.CONFIG.compactDebugDefaultPie=false;clear(mc);
        for(var entry:DebugControls.bindings().entrySet()){entry.getValue().setKey(InputConstants.UNKNOWN);entry.getValue().setDown(false);}KeyMapping.resetMapping();
        var keyboard=(KeyboardHandlerInputAccess)(Object)mc.keyboardHandler;
        keyboard.raichi$originalKeyPress(mc.getWindow().handle(),GLFW.GLFW_PRESS,new KeyEvent(GLFW.GLFW_KEY_F3,0,0));keyboard.raichi$originalKeyPress(mc.getWindow().handle(),GLFW.GLFW_RELEASE,new KeyEvent(GLFW.GLFW_KEY_F3,0,0));DebugControls.tick(mc);check.accept(mc.debugEntries.isOverlayVisible(),"Original KeyboardHandler F3 press and release still opens native debug information");clear(mc);
        bind("debug_overlay",GLFW.GLFW_KEY_F7);bind("debug_pie",GLFW.GLFW_KEY_F8);bind("debug_graph",GLFW.GLFW_KEY_F10);mc.setScreen(new StudioBindingsScreen(null,"Debug ·"));
    }
    static void verifyUi(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        check.accept(mc.screen instanceof StudioBindingsScreen,"The actual Studio binding screen opens for debug controls");
        check.accept(mc.screen.children().stream().filter(child->child instanceof net.minecraft.client.gui.components.Button b&&b.getMessage().getString().equals("Reset")).count()==3,"Focused debug binding search shows exactly the three independent action cards");
        NativeUiActions.keyboardPress(mc,DebugControls.bindings().get("debug_overlay").getTranslatedKeyMessage().getString());NativeUiActions.key(mc,GLFW.GLFW_KEY_F6);
        check.accept(KeyBindingHelper.getBoundKeyOf(DebugControls.bindings().get("debug_overlay")).getValue()==GLFW.GLFW_KEY_F6,"Actual native binding capture assigns the selected debug key");
        check.accept(Files.readString(mc.gameDirectory.toPath().resolve("options.txt")).contains("key_key.raichi.debug_overlay:key.keyboard.f6"),"Assigned debug key is persisted by Minecraft's actual options writer");
        NativeUiActions.keyboardPress(mc,"Reset");check.accept(KeyBindingHelper.getBoundKeyOf(DebugControls.bindings().get("debug_overlay")).equals(InputConstants.UNKNOWN),"Actual native Reset returns the debug action to its unbound default");
        var mapping=DebugControls.bindings().get("debug_overlay");mapping.setKey(KeyBindingHelper.getBoundKeyOf(mc.options.keyInventory));KeyMapping.resetMapping();mc.setScreen(new StudioBindingsScreen(null,"Debug ·"));
        var method=StudioBindingsScreen.class.getDeclaredMethod("conflicts",KeyMapping.class);method.setAccessible(true);check.accept(((String)method.invoke(mc.screen,mapping)).contains(mc.options.keyInventory.getName().equals("key.inventory")?net.minecraft.network.chat.Component.translatable("key.inventory").getString():"Inventory"),"Actual binding conflict report includes the existing inventory key without changing it");
        bind("debug_overlay",GLFW.GLFW_KEY_F3);mc.setScreen(new StudioBindingsScreen(null,"Debug ·"));check.accept(((String)method.invoke(mc.screen,mapping)).contains("original F3"),"Hard-coded original F3 controls are explicitly identified as a binding conflict");
        bind("debug_overlay",GLFW.GLFW_KEY_F7);mc.setScreen(new StudioBindingsScreen(null,"Debug ·"));
    }
    static void showCharts(Minecraft mc){mc.setScreen(null);RaichiClient.CONFIG.compactDebugDefaultPie=false;clear(mc);press(mc,"debug_pie");press(mc,"debug_graph");}
    static void restore(Minecraft mc){if(!saved)return;saved=false;mc.setScreen(null);RaichiClient.CONFIG.compactDebugDefaultPie=false;clear(mc);mc.debugEntries.setOverlayVisible(true);if(pie)mc.getDebugOverlay().toggleProfilerChart();if(graph)mc.getDebugOverlay().toggleFpsCharts();if(network)mc.getDebugOverlay().toggleNetworkCharts();mc.debugEntries.setOverlayVisible(visible);for(var entry:keys.entrySet()){var mapping=DebugControls.bindings().get(entry.getKey());mapping.setKey(entry.getValue());mapping.setDown(false);}KeyMapping.resetMapping();mc.options.save();RaichiClient.CONFIG.modules.put("compact_debug",enabled);RaichiClient.CONFIG.compactDebugDefaultPie=defaultPie;DebugControls.tick(mc);}
    private static void clear(Minecraft mc){mc.debugEntries.setOverlayVisible(true);var overlay=mc.getDebugOverlay();if(overlay.showProfilerChart())overlay.toggleProfilerChart();if(overlay.showFpsCharts())overlay.toggleFpsCharts();if(overlay.showNetworkCharts())overlay.toggleNetworkCharts();mc.debugEntries.setOverlayVisible(false);DebugControls.tick(mc);}
    private static void bind(String id,int key){var mapping=DebugControls.bindings().get(id);mapping.setKey(InputConstants.Type.KEYSYM.getOrCreate(key));mapping.setDown(false);KeyMapping.resetMapping();}
    private static void click(KeyMapping mapping){mapping.setDown(true);KeyMapping.click(KeyBindingHelper.getBoundKeyOf(mapping));}
    private static void press(Minecraft mc,String id){var mapping=DebugControls.bindings().get(id);click(mapping);DebugControls.tick(mc);mapping.setDown(false);DebugControls.tick(mc);}
}
