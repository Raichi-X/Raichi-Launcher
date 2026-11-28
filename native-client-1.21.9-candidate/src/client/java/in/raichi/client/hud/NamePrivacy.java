package in.raichi.client.hud;
import in.raichi.client.RaichiClient;
import net.minecraft.network.chat.Component;
/** Local labels only. Never alters chat packets, identities, server data or permissions. */
public final class NamePrivacy {
    private NamePrivacy(){ }
    public static Component label(Component original,boolean own,boolean tab){
        if(original==null||!RaichiClient.effectiveEnabled("name_privacy"))return original;
        var c=RaichiClient.CONFIG;
        if(!(tab?c.privacyTab:c.privacyNametags)||!(own?c.privacyOwn:c.privacyOthers))return original;
        return Component.literal(own?c.privacyAlias:"Player").withStyle(original.getStyle());
    }
}
