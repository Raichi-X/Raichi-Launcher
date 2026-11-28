package in.raichi.client.hud;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig.HudPlacement;
import in.raichi.client.tools.NearbyTeam;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import java.util.List;
import java.util.function.Function;
public final class TeamViewRenderer {
    private TeamViewRenderer(){ }
    private static List<NearbyTeam.Row> rows(boolean sample){return sample?List.of(new NearbyTeam.Row(Component.literal("Teammate · sample"),12,"NE",0xFF7EE0BD),new NearbyTeam.Row(Component.literal("Builder · sample"),24,"S",0xFF7EE0BD)):NearbyTeam.rows();}
    public static int height(boolean sample){return 20+Math.max(1,rows(sample).size())*16;}
    public static void draw(GuiGraphics g,HudPlacement p,boolean sample,Function<String,Component> style){
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;var list=rows(sample);float scale=(float)HudAppearance.textSize(p);
        g.pose().pushMatrix();try{g.pose().translate(p.padding,p.padding);g.pose().scale(scale,scale);
            g.drawString(mc.font,style.apply(sample?"Nearby team · sample":"Nearby team · "+list.size()+" visible"),0,0,alpha(p.textArgb,p.textOpacity),p.shadow);
            if(list.isEmpty()){g.drawString(mc.font,style.apply("No visible loaded teammates"),0,20,alpha(p.labelArgb,p.textOpacity),p.shadow);return;}
            for(int i=0;i<list.size();i++){var row=list.get(i);int y=20+i*16;
                var name=Component.empty().withStyle(style.apply("").getStyle()).append(row.name().copy());if(c.teamViewOverrideColor)name.withColor(row.color());
                // A bounded native component slice keeps custom colors/bold spans.
                var fitted=mc.font.split(name,135);
                if(!fitted.isEmpty())g.drawString(mc.font,fitted.getFirst(),0,y,alpha(p.textArgb,p.textOpacity),p.shadow);
                String detail=(c.teamViewShowDistance?Math.round(row.distance())+" m":"")+(c.teamViewShowDirection?(c.teamViewShowDistance?" · ":"")+row.direction():"");
                var text=style.apply(detail);g.drawString(mc.font,text,230-mc.font.width(text),y,alpha(p.labelArgb,p.textOpacity),p.shadow);
            }
        }finally{g.pose().popMatrix();}
    }
    private static int alpha(int color,double value){return color&0xFFFFFF|((int)Math.round(((color>>>24)&255)*Math.clamp(value,0,1))<<24);}
}
