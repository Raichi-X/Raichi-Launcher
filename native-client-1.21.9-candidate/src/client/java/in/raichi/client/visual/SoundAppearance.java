package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.client.resources.sounds.SoundInstance;
import java.util.*;
/** Immutable lookup published on edits, so sound ticks never enumerate registries or preferences. */
public final class SoundAppearance {
    private record Values(double volume,double pitch,boolean muted) { }
    private static volatile Map<ResourceLocation,Values> active=Map.of();
    private SoundAppearance(){ }
    public static List<String> installedIds(){var ids=new TreeSet<String>();BuiltInRegistries.SOUND_EVENT.keySet().forEach(id->ids.add(id.toString()));net.minecraft.client.Minecraft.getInstance().getSoundManager().getAvailableSounds().forEach(id->ids.add(id.toString()));return List.copyOf(ids);}
    public static void normalize(ClientConfig c){normalize(c,true);}
    public static void normalize(ClientConfig c,boolean publish){
        if(c.soundRules==null)c.soundRules=new LinkedHashMap<>();
        c.soundRules.entrySet().removeIf(e->e.getKey()==null||e.getKey().length()>128||ResourceLocation.tryParse(e.getKey())==null||e.getValue()==null);
        c.soundRules.values().forEach(SoundRule::normalize);
        c.soundRules.entrySet().removeIf(e->!e.getValue().muted&&e.getValue().volume==1&&e.getValue().pitch==1);
        while(c.soundRules.size()>128)c.soundRules.remove(c.soundRules.keySet().iterator().next());
        Map<ResourceLocation,Values> next=new HashMap<>();
        c.soundRules.forEach((id,rule)->{rule.normalize();next.put(ResourceLocation.parse(id),new Values(rule.volume,rule.pitch,rule.muted));});
        if(publish)active=Map.copyOf(next);
    }
    public static SoundRule edit(String id){
        var rules=RaichiClient.CONFIG.soundRules;
        if(!rules.containsKey(id)&&rules.size()>=128)return null;
        return rules.getOrDefault(id,new SoundRule());
    }
    public static void store(String id,SoundRule rule){
        var c=RaichiClient.CONFIG;
        if(!c.soundRules.containsKey(id)&&c.soundRules.size()>=128)return;
        c.soundRules.put(id,rule);normalize(c);
    }
    private static Values values(SoundInstance sound){return RaichiClient.CONFIG!=null&&RaichiClient.effectiveEnabled("sound_changer")?active.get(sound.getLocation()):null;}
    public static float volume(SoundInstance sound,float original){var value=values(sound);return value==null?original:value.muted()?0:(float)(original*value.volume());}
    public static float pitch(SoundInstance sound,float original){var value=values(sound);return value==null?original:(float)(original*value.pitch());}
}
