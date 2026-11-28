package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
final class HurtColorPages {
    private HurtColorPages(){ }
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Custom hurt model tint",()->c.enabled("hurt_color"),()->c.modules.put("hurt_color",!c.enabled("hurt_color")),y);
        y=s.globalColor("Hurt model color",()->c.hurtColorArgb,v->c.hurtColorArgb=v,y);
        y=s.slider("Tint strength",0,1,.01,c.hurtColorAmount,v->c.hurtColorAmount=v,v->Math.round(v*100)+"%",y);
        y=s.toggle("Your own base model",()->c.hurtColorSelf,()->c.hurtColorSelf=!c.hurtColorSelf,y);
        y=s.toggle("Other player base models",()->c.hurtColorPlayers,()->c.hurtColorPlayers=!c.hurtColorPlayers,y);
        y=s.toggle("Creature base models",()->c.hurtColorCreatures,()->c.hurtColorCreatures=!c.hurtColorCreatures,y);
        return y;
    }
    static void preview(net.minecraft.client.gui.GuiGraphics g,net.minecraft.client.gui.Font font,int x,int y,int width,int height){
        StudioText.draw(g,font,"Base-model tint swatch",x,y,StudioTheme.TEXT,false);
        var c=RaichiClient.CONFIG;int color=in.raichi.client.visual.HurtColorPolicy.tint(0xFFFFFFFF,c.hurtColorArgb,c.hurtColorAmount);
        StudioText.rounded(g,x,y+34,Math.min(width,144),48,8,color);
        int row=y+108;for(String line:java.util.List.of("Only during native hurt feedback","Original texture and alpha retained","Armor and separate layers stay original","Zero strength uses native feedback")){
            if(row>y+height-18)break;StudioText.draw(g,font,StudioText.fit(font,line,width,false),x,row,StudioTheme.MUTED,false);row+=25;
        }
    }
}
