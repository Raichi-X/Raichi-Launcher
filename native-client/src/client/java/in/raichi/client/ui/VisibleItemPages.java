package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.List;

/** Native item models stay original; age labels always identify first observation. */
final class VisibleItemPages {
    private VisibleItemPages(){ }
    static int build(StudioSectionScreen s,String tab,int y){var c=RaichiClient.CONFIG;
        if(tab.equals("Labels")){
            y=s.toggle("Observed item age labels",()->c.enabled("item_age"),()->c.modules.put("item_age",!c.enabled("item_age")),y);
            y=s.toggle("Show age labels while crouching only",()->c.itemAgeCrouch,()->c.itemAgeCrouch=!c.itemAgeCrouch,y);
            y=s.toggle("Include configured expiry estimate",()->c.itemAgeEstimate,()->c.itemAgeEstimate=!c.itemAgeEstimate,y);
            y=s.slider("Assumed lifetime from first observation",30,1200,10,c.itemAgeAssumedSeconds,v->c.itemAgeAssumedSeconds=(int)v,v->Math.round(v)+" seconds · estimate",y);
            y=s.toggle("Show item names with markers",()->c.lootShowName,()->c.lootShowName=!c.lootShowName,y);
            y=s.toggle("Show names while crouching only",()->c.lootNameCrouch,()->c.lootNameCrouch=!c.lootNameCrouch,y);
            y=s.globalColor("Age label color",()->c.itemAgeArgb,v->c.itemAgeArgb=v,y);
            y=s.globalColor("Item name color",()->c.lootNameArgb,v->c.lootNameArgb=v,y);
        }else if(tab.equals("Markers")){
            y=s.toggle("Visible loot markers",()->c.enabled("loot_markers"),()->c.modules.put("loot_markers",!c.enabled("loot_markers")),y);
            y=s.selector("Marker shape",List.of("LINE","OUTLINE","SOLID"),()->c.lootShape,VisibleItemPages::pretty,v->c.lootShape=v,y);
            y=s.selector("Minimum item rarity",List.of("ALL","UNCOMMON","RARE","EPIC"),()->c.lootMinimumRarity,VisibleItemPages::pretty,v->c.lootMinimumRarity=v,y);
            y=s.toggle("Use native item rarity colors",()->c.lootRarity,()->c.lootRarity=!c.lootRarity,y);
            y=s.globalColor("Marker color",()->c.lootArgb,v->c.lootArgb=v,y);
            y=s.slider("Marker opacity",0,1,.01,c.lootOpacity,v->c.lootOpacity=v,v->Math.round(v*100)+"%",y);
            y=s.slider("Marker height",.2,6,.1,c.lootHeight,v->c.lootHeight=v,v->String.format(java.util.Locale.ROOT,"%.1f blocks",v),y);
            y=s.slider("Marker radius",.03,.4,.01,c.lootRadius,v->c.lootRadius=v,v->String.format(java.util.Locale.ROOT,"%.2f blocks",v),y);
            y=s.slider("Marker vertical offset",0,1,.05,c.lootOffsetY,v->c.lootOffsetY=v,v->String.format(java.util.Locale.ROOT,"%.2f blocks",v),y);
            y=s.slider("Line thickness",1,4,.25,c.lootLineWidth,v->c.lootLineWidth=v,v->String.format(java.util.Locale.ROOT,"%.2f px",v),y);
        }else{
            y=s.slider("Maximum item range",4,64,1,c.lootDistance,v->c.lootDistance=v,v->Math.round(v)+" blocks",y);
            y=s.toggle("Fade markers near the range limit",()->c.lootFade,()->c.lootFade=!c.lootFade,y);
            y=s.slider("Start distance fade",0,64,1,c.lootFadeStart,v->c.lootFadeStart=v,v->Math.round(v)+" blocks",y);
            y=s.toggle("Pulse markers near estimated expiry",()->c.itemAgeFlash,()->c.itemAgeFlash=!c.itemAgeFlash,y);
            y=s.slider("Estimate warning window",1,120,1,c.itemAgeWarningSeconds,v->c.itemAgeWarningSeconds=(int)v,v->Math.round(v)+" seconds",y);
            y=s.slider("Warning pulse period",10,100,1,c.itemAgeFlashTicks,v->c.itemAgeFlashTicks=(int)v,v->Math.round(v)+" ticks",y);
            y=s.toggle("Increase pulse frequency near estimate",()->c.itemAgeDynamicFlash,()->c.itemAgeDynamicFlash=!c.itemAgeDynamicFlash,y);
            y=s.slider("Minimum dynamic pulse period",10,100,1,c.itemAgeMinimumFlashTicks,v->c.itemAgeMinimumFlashTicks=(int)v,v->Math.round(v)+" ticks",y);
        }return y;
    }
    private static String pretty(String value){return value.charAt(0)+value.substring(1).toLowerCase(java.util.Locale.ROOT);}
    static void preview(GuiGraphics g,Font font,int x,int y,int width,int height){
        StudioText.draw(g,font,"Visible dropped items",x,y,StudioTheme.TEXT,false);int top=y+32;
        for(String line:List.of("Native models and textures","Seen age starts at first observation","Expiry uses your configured assumption","Server rules or earlier age may differ","World depth and block visibility apply","Reduced motion disables pulsing")){
            StudioText.draw(g,font,StudioText.fit(font,line,width,false),x,top,StudioTheme.MUTED,false);top+=24;
        }
        if(height>220)StudioText.draw(g,font,StudioText.fit(font,"No hidden or unloaded entity scanning",width,false),x,y+height-22,StudioTheme.FAINT,false);
    }
}
