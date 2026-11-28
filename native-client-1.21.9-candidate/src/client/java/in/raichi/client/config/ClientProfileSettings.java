package in.raichi.client.config;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.mojang.blaze3d.platform.InputConstants;
import in.raichi.client.RaichiClient;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** Portable owned preferences; never serializes Minecraft options or another mod's state. */
public final class ClientProfileSettings {
    private static final Gson GSON=new Gson();
    private static final Set<String> EXCLUDED=Set.of("schema","preset","hudProfile","lastAppliedLauncherPreset","lastAppliedLauncherLayoutRequest","previousRenderDistance","previousSimulationDistance","comfortableDistancePreset","zoomDefaultConflictReviewed");
    public Map<String,JsonElement> preferences=new LinkedHashMap<>();
    public Map<String,String> bindings=new LinkedHashMap<>();

    private static boolean portable(Field field){
        int modifiers=field.getModifiers();
        if(!Modifier.isPublic(modifiers)||Modifier.isStatic(modifiers)||Modifier.isTransient(modifiers)||EXCLUDED.contains(field.getName()))return false;
        return field.getType().isPrimitive()||field.getType()==String.class||(field.getName().equals("keyModes")||field.getName().equals("particleRules")||field.getName().equals("soundRules")||field.getName().equals("hitboxRules")||field.getName().equals("packLayouts")||field.getName().equals("heldItemStyle")||field.getName().equals("heldItemOverrides"))||(field.getName().equals("timers")||field.getName().equals("trackedItemIds")||field.getName().equals("cosmeticLooks")||field.getName().equals("compactDebugFields"));
    }
    public static ClientProfileSettings capture(ClientConfig config){
        var snapshot=new ClientProfileSettings();
        for(Field field:ClientConfig.class.getFields())if(portable(field))try{
            JsonElement data=GSON.toJsonTree(field.get(config),field.getGenericType());
            if(field.getName().equals("timers"))for(var timer:data.getAsJsonArray()){var object=timer.getAsJsonObject();object.addProperty("running",false);object.addProperty("elapsedMillis",0);object.addProperty("startedAt",0);}
            snapshot.preferences.put(field.getName(),data);
        }catch(IllegalAccessException ignored){}
        RaichiClient.clientKeyMappings().forEach((id,key)->snapshot.bindings.put(id,key.saveString()));
        return snapshot;
    }
    public ClientProfileSettings copy(){
        var copy=new ClientProfileSettings();
        if(preferences!=null)preferences.forEach((id,value)->{if(id!=null&&value!=null)copy.preferences.put(id,value.deepCopy());});
        if(bindings!=null)copy.bindings.putAll(bindings);
        return copy;
    }
    public void apply(ClientConfig config){
        if(preferences!=null)for(Field field:ClientConfig.class.getFields())if(portable(field)){
            var value=preferences.get(field.getName());if(value==null||value.isJsonNull()||value.toString().length()>((field.getName().equals("particleRules")||field.getName().equals("soundRules")||field.getName().equals("hitboxRules")||field.getName().equals("packLayouts")||field.getName().equals("heldItemStyle")||field.getName().equals("heldItemOverrides"))?196608:16384))continue;
            try{
                Object parsed=GSON.fromJson(value,field.getGenericType());
                if(parsed instanceof Double number&&!Double.isFinite(number))continue;
                if(parsed instanceof Float number&&!Float.isFinite(number))continue;
                if(parsed instanceof String text&&text.length()>4096)continue;
                if(parsed!=null)field.set(config,parsed);
            }catch(RuntimeException|IllegalAccessException ignored){}
        }
        boolean changed=false;
        if(bindings!=null)for(var entry:RaichiClient.clientKeyMappings().entrySet()){
            String encoded=bindings.get(entry.getKey());if(encoded==null||encoded.length()>96)continue;
            try{var key=InputConstants.getKey(encoded);if(!key.equals(net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper.getBoundKeyOf(entry.getValue()))){entry.getValue().setKey(key);changed=true;}}catch(IllegalArgumentException ignored){}
        }
        if(changed){KeyMapping.resetMapping();Minecraft.getInstance().options.save();}
        config.refreshDefaults();
    }
}
