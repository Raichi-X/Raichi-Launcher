package in.raichi.client.cosmetic;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;

/** Small local cosmetic snapshots, separate from HUD positions and other preferences. */
public final class CosmeticLooks {
    public static final class Look {
        public String design="ECLIPSE",head="NONE";
        public boolean cape=true,replaceCape,wings,backpack,hideWithElytra=true,animate=true;
        public double scale=1;
    }
    private CosmeticLooks(){ }
    public static boolean exists(int slot){return RaichiClient.CONFIG.cosmeticLooks!=null&&RaichiClient.CONFIG.cosmeticLooks.containsKey(Integer.toString(slot));}
    public static String save(int slot){
        if(slot<1||slot>3)return "Choose a look slot from 1 to 3";
        var c=RaichiClient.CONFIG;var l=new Look();l.design=c.cosmeticsDesign;l.head=c.cosmeticsHead;
        l.cape=c.cosmeticsCape;l.replaceCape=c.cosmeticsReplaceCape;l.wings=c.cosmeticsWings;l.backpack=c.cosmeticsBackpack;
        l.hideWithElytra=c.cosmeticsHideWithElytra;l.animate=c.cosmeticsAnimate;l.scale=c.cosmeticsScale;
        if(c.cosmeticLooks==null)c.cosmeticLooks=new java.util.LinkedHashMap<>();
        c.cosmeticLooks.put(Integer.toString(slot),l);c.save();return c.saveFailed()?"Could not save look":"Look "+slot+" saved";
    }
    public static String load(int slot){
        var c=RaichiClient.CONFIG;var l=c.cosmeticLooks==null?null:c.cosmeticLooks.get(Integer.toString(slot));
        if(l==null)return "Save this look slot first";
        c.cosmeticsDesign=Cosmetics.DESIGNS.contains(l.design)?l.design:"ECLIPSE";
        c.cosmeticsHead=Cosmetics.HEADS.contains(l.head)?l.head:"NONE";
        c.cosmeticsCape=l.cape;c.cosmeticsReplaceCape=l.replaceCape;c.cosmeticsWings=l.wings;c.cosmeticsBackpack=l.backpack;
        c.cosmeticsHideWithElytra=l.hideWithElytra;c.cosmeticsAnimate=l.animate;
        c.cosmeticsScale=Double.isFinite(l.scale)?Math.max(.65,Math.min(1.4,l.scale)):1;
        c.save();return c.saveFailed()?"Look applied; save failed":"Look "+slot+" applied";
    }
}
