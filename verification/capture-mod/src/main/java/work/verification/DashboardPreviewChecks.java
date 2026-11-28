package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.hud.HudPreviewViewport;
import java.util.function.BiConsumer;
import net.minecraft.client.Minecraft;

/** Actual default placements and native measured bounds, independent of old fixtures. */
final class DashboardPreviewChecks {
    private DashboardPreviewChecks(){ }
    static void verify(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        var saved=RaichiClient.CONFIG;
        var defaults=new ClientConfig();
        var ensure=ClientConfig.class.getDeclaredMethod("ensureDefaults");ensure.setAccessible(true);ensure.invoke(defaults);
        var keysPlacement=saved.hud.get("keystrokes");var effectsPlacement=saved.hud.get("potions");
        var keysEnabled=saved.modules.get("keystrokes");var effectsEnabled=saved.modules.get("potions");
        try{
            saved.hud.put("keystrokes",defaults.placement("keystrokes").copy());saved.hud.put("potions",defaults.placement("potions").copy());
            saved.modules.put("keystrokes",true);saved.modules.put("potions",true);
            int width=mc.getWindow().getGuiScaledWidth(),height=mc.getWindow().getGuiScaledHeight();
            var keys=RaichiClient.HUD.placementBounds(RaichiClient.HUD.widget("keystrokes"),width,height);
            var effects=RaichiClient.HUD.placementBounds(RaichiClient.HUD.widget("potions"),width,height);
            check.accept(effects.y()+effects.height()<keys.y(),"Actual fresh default potion and keystroke placements remain separated in the real viewport");
            var stage=HudPreviewViewport.fit(16,174,1000,190,width,height);
            check.accept(stage.projectY(effects.y()+effects.height())<stage.projectY(keys.y()),"An extreme wide dashboard preserves the default potion-to-keystroke gap");
            String keyHit=RaichiClient.HUD.dashboardWidgetAt(null,16,174,1000,190,stage.projectX(keys.x()+keys.width()/2.0),stage.projectY(keys.y()+keys.height()/2.0));
            String effectHit=RaichiClient.HUD.dashboardWidgetAt(null,16,174,1000,190,stage.projectX(effects.x()+effects.width()/2.0),stage.projectY(effects.y()+effects.height()/2.0));
            check.accept("keystrokes".equals(keyHit)&&"potions".equals(effectHit),"Aspect-fitted painting and real dashboard hit testing identify both default widgets correctly");
            check.accept(RaichiClient.HUD.dashboardWidgetAt(null,16,174,1000,190,stage.x()-1,stage.y())==null,"Dashboard letterbox area does not select a hidden widget");
        }finally{
            if(keysPlacement==null)saved.hud.remove("keystrokes");else saved.hud.put("keystrokes",keysPlacement);
            if(effectsPlacement==null)saved.hud.remove("potions");else saved.hud.put("potions",effectsPlacement);
            if(keysEnabled==null)saved.modules.remove("keystrokes");else saved.modules.put("keystrokes",keysEnabled);
            if(effectsEnabled==null)saved.modules.remove("potions");else saved.modules.put("potions",effectsEnabled);
        }
    }
}
