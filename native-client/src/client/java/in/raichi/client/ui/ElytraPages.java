package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ElytraTools;
import java.util.*;
final class ElytraPages {
    private static String selected="0";
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;var mc=s.client();
        y=s.toggle("Elytra presentation and wear display",()->c.enabled("elytra_tools"),()->c.setEnabled("elytra_tools",!c.enabled("elytra_tools")),y);
        y=s.toggle("Observed wear estimate",()->c.elytraWearEstimate,()->c.elytraWearEstimate=!c.elytraWearEstimate,y);
        y=s.slider("Visual wing spread",.5,1.5,.05,c.elytraWingSpread,v->c.elytraWingSpread=v,v->Math.round(v*100)+"%",y);
        y=s.button(()->"Position and appearance",()->mc.setScreen(new HudEditorScreen(s,"elytra_tools","Properties")),y);
        var slots=new ArrayList<String>();if(mc.player!=null)for(int i=0;i<9;i++)if(ElytraTools.eligible(mc.player.getInventory().getItem(i)))slots.add(String.valueOf(i));
        if(!slots.isEmpty()){if(!slots.contains(selected))selected=slots.get(0);y=s.selector("Explicit swap source",slots,()->selected,v->"Slot "+(Integer.parseInt(v)+1)+" · "+mc.player.getInventory().getItem(Integer.parseInt(v)).getHoverName().getString(),v->selected=v,y);
            y=s.button(()->"Swap chosen hotbar item with chest slot",()->s.message(ElytraTools.swap(Integer.parseInt(selected))),y);
        }else y=s.button(()->"Place an Elytra or chestplate in your hotbar to swap",()->s.message("The swap uses one original Minecraft armor-slot action. Closed containers, empty cursor and completed glide required."),y);
        return s.button(()->"Wear estimates use observed gliding damage; no physics changes",()->s.message("Unbreaking, repairs, server rules and future use can change the estimate. Cosmetic wing spread never changes movement or equipment."),y);
    }
}
