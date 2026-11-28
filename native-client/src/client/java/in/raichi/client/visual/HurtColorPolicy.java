package in.raichi.client.visual;
/** Compose with the original model tint; keep its alpha and per-channel personality. */
public final class HurtColorPolicy {
    private HurtColorPolicy(){ }
    public static int tint(int original,int chosen,double amount){
        double strength=Double.isFinite(amount)?Math.max(0,Math.min(1,amount)):0;
        int result=original&0xFF000000;
        for(int shift:new int[]{16,8,0}){int source=original>>>shift&255,channel=chosen>>>shift&255;result|=(int)Math.round(source*(1-strength+strength*channel/255.0))<<shift;}
        return result;
    }
}
