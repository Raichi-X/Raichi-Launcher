package in.raichi.client.hud;
import in.raichi.client.config.ClientConfig.HudPlacement;
/** Styling only. Position, anchor, module size, lock, visibility and data are never copied. */
public final class HudAppearance {
    private HudAppearance(){}
    /** Presentation preset only: callers retain position, size, visibility and data. */
    public static HudPlacement reference(){
        var p=new HudPlacement();p.fontFamily="UNIFORM";p.fontWeight="MEDIUM";p.labelWeight="REGULAR";
        p.textArgb=0xFFF2F3F5;p.valueColorMode="CUSTOM";p.labelArgb=0xFFB6BBC4;p.textSize=1;p.separateLabelStyle=true;
        p.background=false;p.backgroundArgb=0xFF111318;p.opacity=.48;p.cornerRadius=3;p.padding=4;
        p.outline=false;p.borderArgb=0xFF969DAC;p.borderOpacity=.14;p.shadow=true;p.cardShadow=false;
        p.shadowOpacity=.12;p.shadowRadius=4;p.shadowOffset=1;p.backgroundBlur=0;p.iconVisible=true;
        return p;
    }
    public static void copy(HudPlacement from,HudPlacement to){
        to.fontFamily=from.fontFamily;to.fontWeight=from.fontWeight;to.labelWeight=from.labelWeight;
        to.bold=from.bold;to.labelBold=from.labelBold;to.textSize=from.textSize;to.textAlignment=from.textAlignment;
        to.textArgb=from.textArgb;to.valueColorMode=from.valueColorMode;to.labelArgb=from.labelArgb;to.textOpacity=from.textOpacity;
        to.separateLabelStyle=from.separateLabelStyle;to.background=from.background;to.backgroundArgb=from.backgroundArgb;
        to.labelVisible=from.labelVisible;to.labelStyle=from.labelStyle;
        to.opacity=from.opacity;to.outline=from.outline;to.borderArgb=from.borderArgb;to.borderOpacity=from.borderOpacity;
        to.backgroundBlur=from.backgroundBlur;
        to.cornerRadius=from.cornerRadius;to.padding=from.padding;to.lineSpacing=from.lineSpacing;
        to.shadow=from.shadow;to.cardShadow=from.cardShadow;to.shadowArgb=from.shadowArgb;
        to.shadowOpacity=from.shadowOpacity;to.shadowRadius=from.shadowRadius;to.shadowOffset=from.shadowOffset;to.iconVisible=from.iconVisible;
    }
    public static String weight(HudPlacement p,boolean label){String w=label?p.labelWeight:p.fontWeight;return w==null?(label?p.labelBold:p.bold)?"BOLD":"REGULAR":w;}
    public static final java.util.List<String> FAMILIES=java.util.List.of("UNIFORM","DM_SANS","GEIST","POPPINS","FIRA_SANS","BARLOW","PLEX_CONDENSED","PIXEL");
    public static String familyName(String value){return switch(value==null?"":value){case "DM_SANS"->"DM Sans";case "GEIST"->"Geist";case "POPPINS"->"Poppins";case "FIRA_SANS"->"Fira Sans";case "BARLOW"->"Barlow";case "PLEX_CONDENSED"->"IBM Plex Sans Condensed";case "PIXEL"->"Minecraft";default->"Inter";};}
    public static boolean outline(HudPlacement p){return !"PIXEL".equalsIgnoreCase(p.fontFamily);}
    public static String nextFamily(String value){return FAMILIES.get((FAMILIES.indexOf(value)+1)%FAMILIES.size());}
    public static String font(HudPlacement p,boolean label){
        String suffix=switch(weight(p,label)){case "MEDIUM"->"medium";case "SEMIBOLD"->"semibold";case "BOLD"->"bold";default->"regular";};
        if("GEIST".equals(p.fontFamily))return "geist_"+suffix;
        if("DM_SANS".equals(p.fontFamily))return "dm_"+suffix;
        String added=switch(p.fontFamily==null?"":p.fontFamily){case "POPPINS"->"poppins";case "FIRA_SANS"->"firasans";case "BARLOW"->"barlow";case "PLEX_CONDENSED"->"ibmplexsanscondensed";default->"";};
        if(!added.isEmpty())return added+"_"+suffix;
        return suffix.equals("regular")?"clean":"clean_"+suffix;
    }
    public static double textSize(HudPlacement p){return Double.isFinite(p.textSize)?Math.max(.6,Math.min(2,p.textSize)):1;}
}
