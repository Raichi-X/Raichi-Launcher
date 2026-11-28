package work.verification;

import com.google.gson.Gson;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.visual.SoundAppearance;
import in.raichi.client.visual.SoundRule;
import java.util.LinkedHashMap;
import java.util.function.BiConsumer;

/** Real production namespace: detached baseline construction must have no live effects. */
final class ResetDefaultProductionChecks {
    static void verify(BiConsumer<Boolean,String> check)throws Exception{
        var c=RaichiClient.CONFIG;var json=new Gson();String original=json.toJson(c);var rules=c.soundRules;
        try{
            c.soundRules=new LinkedHashMap<>(rules);var probe=new SoundRule();probe.volume=.37;c.soundRules.put("minecraft:entity.player.hurt",probe);SoundAppearance.normalize(c);
            var active=SoundAppearance.class.getDeclaredField("active");active.setAccessible(true);Object published=active.get(null);String staged=json.toJson(c);
            check.accept(!((java.util.Map<?,?>)published).isEmpty(),"Default isolation check starts with a real nonempty published sound-rule cache");
            var defaults=ClientConfig.defaultSettings();check.accept(active.get(null)==published&&json.toJson(c).equals(staged),"Production detached defaults preserve the live configuration and nonempty sound cache");
            defaults.placement("verification-unregistered-widget");check.accept(active.get(null)==published,"Detached fallback placement normalization also preserves the live sound cache");
            var resets=Class.forName("in.raichi.client.ui.SettingsResets");var feature=resets.getDeclaredMethod("feature",String.class,String.class,String.class);feature.setAccessible(true);
            for(var route:new String[][]{{"Appearance",null,"General"},{"Module","armor","Appearance"},{"Glint","glint","General"},{"LogCare",null,"General"}}){Object scope=feature.invoke(null,(Object[])route);var slots=scope.getClass().getDeclaredMethod("slots");slots.setAccessible(true);check.accept(!((java.util.List<?>)slots.invoke(scope)).isEmpty(),"Production JAR resolves an owned reset scope: "+route[0]+" / "+route[2]);}
            check.accept(active.get(null)==published&&json.toJson(c).equals(staged),"Preparing production reset controls never changes live settings or publishes a default sound cache");
        }finally{c.soundRules=rules;SoundAppearance.normalize(c);}
        check.accept(json.toJson(c).equals(original),"Default-isolation compatibility fixture restores the exact original client configuration");
    }
}
