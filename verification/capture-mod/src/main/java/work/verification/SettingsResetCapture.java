package work.verification;

import com.google.gson.*;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.ui.*;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.ConfirmScreen;
import java.lang.reflect.*;
import java.nio.file.*;
import java.util.*;
import java.util.function.BiConsumer;

/** Only runs in the marked generated world. Uses real settings buttons and saves. */
final class SettingsResetCapture {
    private static final Gson JSON=new GsonBuilder().setPrettyPrinting().create();
    private int stage,ticks;private String saved,protectedData;private ClientConfig owner,defaults;
    private double glintSpeed,glintStrength;private int customX,customY;private boolean customArmor,customBars;private double customScale;
    private final List<String> protectedNames=List.of("savedHudLayouts","serverProfiles","waypoints","timers","keybinds","favoriteModules","chatAliases","chatTemplates","inventorySwapBindings","inventoryLockedSlots","inventoryProtectedItems","crosshairPattern","crosshairSavedDesigns","packFavorites","activeWaypointId","recordingMarkerName","cosmeticsDesign","cosmeticsHead");
    private static Object call(String method,Class<?>[] types,Object...args)throws Exception{var m=Class.forName("in.raichi.client.ui.SettingsResets").getDeclaredMethod(method,types);m.setAccessible(true);return m.invoke(null,args);}
    private static Object feature(String page,String module,String tab)throws Exception{return call("feature",new Class<?>[]{String.class,String.class,String.class},page,module,tab);}
    private static Object member(Object object,String method)throws Exception{var m=object.getClass().getDeclaredMethod(method);m.setAccessible(true);return m.invoke(object);}
    private static String apply(Object scope)throws Exception{return(String)call("apply",new Class<?>[]{scope.getClass()},scope);}
    private static String undo(Object scope)throws Exception{return(String)call("undo",new Class<?>[]{scope.getClass()},scope);}
    private String protectedData(ClientConfig c)throws Exception{var result=new JsonObject();for(String name:protectedNames)result.add(name,JSON.toJsonTree(ClientConfig.class.getField(name).get(c)));return result.toString();}
    private void next(int value){stage=value;ticks=0;}
    private static boolean button(Minecraft mc,String label){return mc.screen.children().stream().anyMatch(w->w instanceof AbstractWidget item&&item.visible&&item.active&&item.getMessage().getString().equals(label));}
    private void scopeInventory(Minecraft mc,BiConsumer<Boolean,String> output)throws Exception{
        var cache=Class.forName("in.raichi.client.visual.SoundAppearance").getDeclaredField("active");cache.setAccessible(true);Object before=cache.get(null);
        var rows=new ArrayList<Map<String,Object>>();var forbidden=new HashSet<>(protectedNames);for(String page:StudioNavigation.PAGES){String module=StudioNavigation.pageModule(page);Object scope=feature(page,module,"General");var slots=(List<?>)member(scope,"slots");int settings=0;for(var slot:slots){String id=(String)member(slot,"id");if(id.startsWith("config:")){settings++;if(forbidden.contains(id.substring(7)))throw new AssertionError("Saved data included in defaults: "+id);}}rows.add(Map.of("page",page,"module",Objects.toString(module,""),"slots",slots.size(),"settings",settings,"classification",slots.isEmpty()?"saved data or separate editor":settings==0?"module state only":"owned settings"));}
        output.accept(cache.get(null)==before,"Detached defaults and every feature scope leave the active sound cache untouched");
        output.accept(rows.size()==StudioNavigation.PAGES.length,"Every registered settings destination has an explicit reset scope inventory");
        Files.writeString(mc.gameDirectory.toPath().resolve("settings-reset-scope-inventory.json"),JSON.toJson(rows)+"\n");
    }
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> output,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>650)throw new AssertionError("Settings reset phase timed out: "+stage);
        var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{
                output.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.player!=null&&mc.hasSingleplayerServer(),"Settings reset input is restricted to the marked generated world");
                owner=c;saved=JSON.toJson(c);glintSpeed=mc.options.glintSpeed().get();glintStrength=mc.options.glintStrength().get();defaults=ClientConfig.defaultSettings();scopeInventory(mc,output);
                c.chatAliases="!resetfixture=keep";c.chatTemplates="Reset fixture composer";c.inventoryLockedSlots="0,8";c.inventoryProtectedItems="minecraft:diamond";c.packFavorites="vanilla";c.recordingMarkerName="Keep this marker";c.favoriteModules.add("armor");c.saveHudLayout("Reset fixture layout");protectedData=protectedData(c);
                customArmor=c.armorPercent=!defaults.armorPercent;customBars=c.armorBars=!defaults.armorBars;customX=c.placement("armor").x+=37;customY=c.placement("armor").y+=23;customScale=c.placement("armor").scale=1.55;c.save();mc.setScreen(ModuleSettingsScreen.forModule(null,"armor"));next(1);
            }
            case 1->{if(ticks<20)return false;output.accept(button(mc,"Defaults"),"Armor general exposes an active Defaults header button");var header=NativeUiActions.button(mc,"Defaults");output.accept(StudioText.fit(mc.font,header.getMessage().getString(),header.getWidth()-38,true).equals("Defaults"),"Defaults header text fits beside its icon without truncation");NativeUiActions.press(mc,"Defaults");next(2);}
            case 2->{if(ticks<15)return false;output.accept(c.armorPercent==defaults.armorPercent&&c.armorBars==defaults.armorBars,"Actual native Reset restores the armor content defaults");output.accept(c.placement("armor").x==customX&&c.placement("armor").y==customY&&c.placement("armor").scale==customScale,"Armor behavior reset preserves its geometry");output.accept(protectedData(c).equals(protectedData),"Feature reset preserves nonempty saved layouts, composers, protections and favorites");var header=NativeUiActions.button(mc,"Undo reset");output.accept(StudioText.fit(mc.font,header.getMessage().getString(),header.getWidth()-38,true).equals("Undo reset"),"Undo reset header text fits beside its icon without truncation");capture.accept("57-reset-armor-defaults.png",()->{NativeUiActions.press(mc,"Undo reset");next(3);});}
            case 3->{if(ticks<15)return false;output.accept(c.armorPercent==customArmor&&c.armorBars==customBars,"Actual native Undo reset restores the previous armor values");NativeUiActions.press(mc,"Appearance");next(4);}
            case 4->{if(ticks<15)return false;var p=c.placement("armor");p.textSize=1.7;p.padding=13;p.background=true;c.save();NativeUiActions.press(mc,"Defaults");next(5);}
            case 5->{if(ticks<15)return false;var p=c.placement("armor");output.accept(p.textSize==defaults.placement("armor").textSize&&p.padding==defaults.placement("armor").padding,"Actual Appearance reset restores widget presentation");output.accept(p.x==customX&&p.y==customY&&p.scale==customScale,"Appearance reset preserves widget position and scale");p.textSize=1.25;c.save();NativeUiActions.press(mc,"Undo reset");next(6);}
            case 6->{if(ticks<15)return false;var p=c.placement("armor");output.accept(p.textSize==1.25&&p.padding==13&&p.background,"Undo keeps a later text-size edit while restoring other appearance settings");NativeUiActions.press(mc,"Layout");next(7);}
            case 7->{if(ticks<15)return false;NativeUiActions.press(mc,"Defaults");next(8);}
            case 8->{if(ticks<15)return false;var p=c.placement("armor");var d=defaults.placement("armor");output.accept(p.x==d.x&&p.y==d.y&&p.scale==d.scale&&p.anchor.equals(d.anchor),"Actual Layout reset restores factory geometry");output.accept(p.textSize==1.25&&p.padding==13,"Layout reset preserves the current presentation");capture.accept("58-reset-layout-defaults.png",()->{NativeUiActions.press(mc,"Undo reset");next(9);});}
            case 9->{if(ticks<15)return false;var p=c.placement("armor");output.accept(p.x==customX&&p.y==customY&&p.scale==customScale,"Actual Layout Undo restores custom geometry");mc.options.glintSpeed().set(.12);mc.options.glintStrength().set(.23);mc.setScreen(StudioNavigation.open(null,"Glint"));next(10);}
            case 10->{if(ticks<15)return false;NativeUiActions.press(mc,"Defaults");next(11);}
            case 11->{if(ticks<15)return false;Object speed=((in.raichi.client.mixin.OptionDefaultsAccess<?>)(Object)mc.options.glintSpeed()).raichi$initialValue(),strength=((in.raichi.client.mixin.OptionDefaultsAccess<?>)(Object)mc.options.glintStrength()).raichi$initialValue();output.accept(mc.options.glintSpeed().get().equals(speed)&&mc.options.glintStrength().get().equals(strength),"Actual native glint sliders restore their constructed OptionInstance defaults");NativeUiActions.press(mc,"Undo reset");next(12);}
            case 12->{if(ticks<15)return false;output.accept(mc.options.glintSpeed().get()==.12&&mc.options.glintStrength().get()==.23,"Native glint option undo restores both previous slider values");
                var p=c.placement("fps");p.appearanceOverride=false;p.textSize=1.4;c.globalHudAppearance.textSize=1.4;Object scope=feature("Appearance",null,"General");apply(scope);output.accept(!p.appearanceOverride&&p.textSize==defaults.globalHudAppearance.textSize,"Shared defaults refresh inherited presentation while retaining inheritance");undo(scope);output.accept(!p.appearanceOverride&&p.textSize==1.4&&c.globalHudAppearance.textSize==1.4,"Shared appearance undo restores global and inherited styles together");
                c.worldVisualTime=1234;mc.setScreen(new StudioHubScreen(null,"Visuals"));next(13);
            }
            case 13->{if(ticks<15)return false;NativeUiActions.press(mc,"Defaults");next(14);}
            case 14->{if(ticks<10)return false;output.accept(mc.screen instanceof ConfirmScreen&&c.worldVisualTime==1234,"Section reset opens a real confirmation without changing settings");capture.accept("59-reset-section-confirm.png",()->{NativeUiActions.press(mc,"Cancel");next(15);});}
            case 15->{if(ticks<12)return false;output.accept(c.worldVisualTime==1234,"Cancel preserves the entire section");NativeUiActions.press(mc,"Defaults");next(16);}
            case 16->{if(ticks<10)return false;NativeUiActions.press(mc,"Restore defaults");next(17);}
            case 17->{if(ticks<15)return false;output.accept(c.worldVisualTime==defaults.worldVisualTime,"Confirmed actual section reset restores the owned world setting");output.accept(protectedData(c).equals(protectedData),"Confirmed section reset preserves all protected fixture data");NativeUiActions.press(mc,"Undo reset");next(18);}
            case 18->{if(ticks<15)return false;output.accept(c.worldVisualTime==1234,"Actual section Undo restores previous settings");restore(mc);output.accept(JSON.toJson(RaichiClient.CONFIG).equals(saved),"Reset fixture restores the exact original client configuration");output.accept(mc.options.glintSpeed().get()==glintSpeed&&mc.options.glintStrength().get()==glintStrength,"Reset fixture restores the exact original native options");return true;}
        }
        return false;
    }
    void restore(Minecraft mc)throws Exception{if(saved==null)return;mc.setScreen(null);var original=JSON.fromJson(saved,ClientConfig.class);for(var field:ClientConfig.class.getFields())if(!Modifier.isStatic(field.getModifiers())&&!Modifier.isFinal(field.getModifiers()))field.set(owner,field.get(original));owner.refreshDefaults();owner.save();mc.options.glintSpeed().set(glintSpeed);mc.options.glintStrength().set(glintStrength);mc.options.save();}
}
