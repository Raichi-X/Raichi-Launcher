package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import java.util.List;
final class ItemPresentationPages {
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Flat dropped-item icons",()->c.enabled("flat_items"),()->c.setEnabled("flat_items",!c.enabled("flat_items")),y);
        y=s.toggle("Independent potion shine",()->c.enabled("shiny_potions"),()->c.setEnabled("shiny_potions",!c.enabled("shiny_potions")),y);
        y=s.toggle("Potion glint",()->c.shinyPotionGlint,()->c.shinyPotionGlint=!c.shinyPotionGlint,y);
        y=s.toggle("Enchantment quick labels",()->c.enabled("enchantment_labels"),()->c.setEnabled("enchantment_labels",!c.enabled("enchantment_labels")),y);
        y=s.slider("Enchantment count",1,3,1,c.enchantmentLabelLimit,v->c.enchantmentLabelLimit=(int)v,v->(int)v+" entries",y);
        y=s.slider("Enchantment text size",.35,.65,.05,c.enchantmentLabelScale,v->c.enchantmentLabelScale=v,v->Math.round(v*100)+"%",y);
        y=s.globalColor("Enchantment label color",()->c.enchantmentLabelArgb,v->c.enchantmentLabelArgb=v,y);
        y=s.toggle("Native hotbar customizer",()->c.enabled("native_hotbar"),()->c.setEnabled("native_hotbar",!c.enabled("native_hotbar")),y);
        y=s.selector("Hotbar frame",List.of("NATIVE","FLAT","OUTLINE"),()->c.nativeHotbarStyle,v->v.substring(0,1)+v.substring(1).toLowerCase(java.util.Locale.ROOT),v->c.nativeHotbarStyle=v,y);
        y=s.slider("Hotbar size",.5,1.5,.05,c.nativeHotbarScale,v->c.nativeHotbarScale=v,v->Math.round(v*100)+"%",y);
        y=s.slider("Hotbar horizontal offset",-300,300,2,c.nativeHotbarX,v->c.nativeHotbarX=v,v->Math.round(v)+" px",y);
        y=s.slider("Hotbar vertical offset",-200,0,2,c.nativeHotbarY,v->c.nativeHotbarY=v,v->Math.round(v)+" px",y);
        y=s.globalColor("Hotbar native tint",()->c.nativeHotbarTint,v->c.nativeHotbarTint=v,y);
        y=s.globalColor("Hotbar selection accent",()->c.nativeHotbarAccent,v->c.nativeHotbarAccent=v,y);
        y=s.globalColor("Flat hotbar background",()->c.nativeHotbarBackground,v->c.nativeHotbarBackground=v,y);
        return s.globalColor("Hotbar frame border",()->c.nativeHotbarBorder,v->c.nativeHotbarBorder=v,y);
    }
}
