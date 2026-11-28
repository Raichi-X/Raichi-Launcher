package in.raichi.client.ui;

import com.google.gson.Gson;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.*;

/** Explicit feature ownership, normalized defaults, and a single session undo. */
final class SettingsResets {
    private record Ownership(Set<String> fields,Set<String> modules) { }
    record Scope(String key,String label,List<SettingsResetTransaction.Slot> slots) { boolean available(){return !slots.isEmpty();} }
    private static final Gson JSON=new Gson();
    private static final Map<String,Ownership> INDEX=readIndex();
    private static final Set<String> COLLECTION_SETTINGS=Set.of("compactDebugFields","soundRules","hitboxRules","particleRules","heldItemOverrides","heldItemStyle");
    private static final Set<String> PROTECTED=Set.of("nativeMusicName","schema","activeWaypointId","recordingMarkerName","crosshairPattern","crosshairSavedDesigns","cosmeticCapePath","cosmeticSkinPath","chatAliases","chatTemplates","inventorySwapBindings","inventoryLockedSlots","inventoryProtectedItems","packFavorites","hudProfile","preset");
    private static final Set<String> COSMETIC_PREFERENCES=Set.of("cosmeticsAnimate","cosmeticsHideWithElytra","cosmeticsReplaceCape","cosmeticsScale");
    private static final Set<String> GEOMETRY=Set.of("x","y","scale","anchor","locked","hidden","visibilityMode");
    private static SettingsResetTransaction undo;
    private static String undoKey="";
    private static ClientConfig undoConfig;
    private static long undoVisit=-1;
    private SettingsResets(){ }
    private static Map<String,Ownership> readIndex(){var index=new LinkedHashMap<String,Ownership>();try(var input=SettingsResets.class.getResourceAsStream("/assets/raichi/settings-reset.tsv")){
        if(input==null)return Map.of();try(var reader=new BufferedReader(new InputStreamReader(input,StandardCharsets.UTF_8))){for(String line;(line=reader.readLine())!=null;){var parts=line.split("\t",-1);if(parts.length==3)index.put(parts[0],new Ownership(words(parts[1]),words(parts[2])));}}
    }catch(IOException ignored){return Map.of();}return Map.copyOf(index);}
    private static Set<String> words(String text){return text.isBlank()?Set.of():new LinkedHashSet<>(Arrays.asList(text.split(",")));}
    static Scope feature(String page,String module,String tab){
        var c=RaichiClient.CONFIG;var defaults=ClientConfig.defaultSettings();var slots=new ArrayList<SettingsResetTransaction.Slot>();
        String key="feature:"+page+":"+Objects.toString(module,"")+":"+tab;
        boolean hud=module!=null&&RaichiClient.HUD.widget(module)!=null;
        if(hud&&Set.of("Appearance","Layout").contains(tab)){
            placement(slots,c,defaults,module,tab.equals("Layout"));
            return new Scope(key,tab.toLowerCase(Locale.ROOT),slots);
        }
        ownership(slots,c,defaults,"P:"+page);if(module!=null){ownership(slots,c,defaults,"M:"+module);String linked=StudioNavigation.modulePage(module);if(!linked.equals("Module")&&!linked.equals(page))ownership(slots,c,defaults,"P:"+linked);module(slots,c,defaults,module);mode(slots,c,defaults,module);}
        if(page.equals("Appearance")){
            style(slots,c,c.globalHudAppearance,defaults.globalHudAppearance,"global",()->c.globalHudAppearance,false);
            // Inherited styles change with the shared style and belong to this undo.
            for(var entry:c.hud.entrySet())if(entry.getValue()!=null&&!entry.getValue().appearanceOverride){String id=entry.getKey();style(slots,c,entry.getValue(),defaults.globalHudAppearance,"inherited:"+id,()->c.hud.get(id),false);}
        }
        if(page.equals("Glint")||"glint".equals(module))nativeGlint(slots,c);
        return new Scope(key,"feature",slots);
    }
    static Scope widget(String id,String tab){var scope=feature("Module",id,tab);if(!tab.equals("Appearance"))return scope;var slots=new ArrayList<>(scope.slots());var c=RaichiClient.CONFIG;try{field(slots,c,c.placement(id),ClientConfig.defaultSettings().placement(id),ClientConfig.HudPlacement.class.getField("scale"),"widget:"+id+":scale",()->c.hud.get(id));}catch(NoSuchFieldException e){throw new IllegalStateException(e);}return new Scope(scope.key(),scope.label(),slots);}
    static Scope section(String key,List<String> routes){var slots=new ArrayList<SettingsResetTransaction.Slot>();for(String route:routes){String module=route.startsWith("module:")?route.substring(7):StudioNavigation.pageModule(route);if(module==null)module=switch(route){case "Movement"->"walking";case "Input"->"keystrokes";case "Coordinates"->"coordinates";default->null;};var scope=feature(route.startsWith("module:")?"Module":route,module,"General");slots.addAll(scope.slots());}return new Scope("section:"+key,"section",slots);}
    private static void ownership(List<SettingsResetTransaction.Slot> slots,ClientConfig c,ClientConfig defaults,String key){var own=INDEX.get(key);if(own==null)return;for(String name:own.fields()){
        if(PROTECTED.contains(name)||name.startsWith("last")||name.startsWith("cosmetic")&&!COSMETIC_PREFERENCES.contains(name))continue;
        try{var field=ClientConfig.class.getField(name);if(Modifier.isStatic(field.getModifiers()))continue;Class<?> type=field.getType();if(!type.isPrimitive()&&type!=String.class&&!COLLECTION_SETTINGS.contains(name))continue;field(slots,c,c,defaults,field,"config:"+name,()->RaichiClient.CONFIG);}catch(NoSuchFieldException ignored){ }
    }for(String id:own.modules())module(slots,c,defaults,id);}
    private static void placement(List<SettingsResetTransaction.Slot> slots,ClientConfig c,ClientConfig defaults,String id,boolean layout){var p=c.placement(id);style(slots,c,p,defaults.placement(id),"widget:"+id,()->c.hud.get(id),layout);}
    private static void style(List<SettingsResetTransaction.Slot> slots,ClientConfig c,ClientConfig.HudPlacement target,ClientConfig.HudPlacement defaults,String prefix,Supplier<Object> current,boolean layout){for(var field:ClientConfig.HudPlacement.class.getFields())if(!Modifier.isStatic(field.getModifiers())&&GEOMETRY.contains(field.getName())==layout&&!(prefix.startsWith("inherited:")&&field.getName().equals("appearanceOverride")))field(slots,c,target,defaults,field,prefix+":"+field.getName(),current);}
    private static void field(List<SettingsResetTransaction.Slot> slots,ClientConfig c,Object target,Object defaults,Field field,String id,Supplier<Object> current){
        try{String baseline=JSON.toJson(field.get(defaults),field.getGenericType());slots.add(new SettingsResetTransaction.Slot(id,()->{try{return JSON.toJson(field.get(target),field.getGenericType());}catch(IllegalAccessException e){throw new IllegalStateException(e);}},value->{try{field.set(target,JSON.fromJson(value,field.getGenericType()));}catch(IllegalAccessException e){throw new IllegalStateException(e);}},()->RaichiClient.CONFIG==c&&current.get()==target,baseline));}catch(IllegalAccessException e){throw new IllegalStateException(e);}
    }
    private static void module(List<SettingsResetTransaction.Slot> slots,ClientConfig c,ClientConfig defaults,String id){slots.add(new SettingsResetTransaction.Slot("module:"+id,()->String.valueOf(c.enabled(id)),value->c.modules.put(id,Boolean.parseBoolean(value)),()->RaichiClient.CONFIG==c,String.valueOf(defaults.enabled(id))));}
    private static void mode(List<SettingsResetTransaction.Slot> slots,ClientConfig c,ClientConfig defaults,String id){slots.add(new SettingsResetTransaction.Slot("mode:"+id,()->c.keyModes.getOrDefault(id,"TOGGLE"),value->c.keyModes.put(id,value),()->RaichiClient.CONFIG==c,defaults.keyModes.getOrDefault(id,"TOGGLE")));}
    private static void nativeGlint(List<SettingsResetTransaction.Slot> slots,ClientConfig c){var mc=net.minecraft.client.Minecraft.getInstance();if(mc.options==null)return;nativeOption(slots,c,"glint-speed",mc.options.glintSpeed());nativeOption(slots,c,"glint-strength",mc.options.glintStrength());}
    @SuppressWarnings("unchecked") private static void nativeOption(List<SettingsResetTransaction.Slot> slots,ClientConfig c,String id,net.minecraft.client.OptionInstance<Double> option){double baseline=((in.raichi.client.mixin.OptionDefaultsAccess<Double>)(Object)option).raichi$initialValue();slots.add(new SettingsResetTransaction.Slot("native:"+id,()->String.valueOf(option.get()),value->option.set(Double.parseDouble(value)),()->RaichiClient.CONFIG==c,String.valueOf(baseline)));}
    static boolean canUndo(Scope scope){return undo!=null&&undoConfig==RaichiClient.CONFIG&&undoVisit==StudioSession.visit()&&undoKey.equals(scope.key());}
    private static void save(){RaichiClient.CONFIG.save();var mc=net.minecraft.client.Minecraft.getInstance();if(mc.options!=null)mc.options.save();}
    static String apply(Scope scope){try{var transaction=SettingsResetTransaction.apply(scope.slots());undo=transaction.size()==0?null:transaction;undoKey=scope.key();undoConfig=RaichiClient.CONFIG;undoVisit=StudioSession.visit();save();return transaction.size()==0?"Already using defaults":"Defaults restored · Undo available";}catch(RuntimeException failure){undo=null;return "Reset failed · settings retained";}}
    static String undo(Scope scope){if(!canUndo(scope))return "No reset to undo";var result=undo.undo();undo=null;save();return result.preserved()==0?"Previous settings restored":"Restored · newer edits kept";}
}
