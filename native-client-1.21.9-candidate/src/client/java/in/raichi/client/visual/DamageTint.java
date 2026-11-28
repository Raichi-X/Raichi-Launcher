package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
/** Small edge gradients, no framebuffer pass, world scan or image allocation. */
public final class DamageTint {
    private static java.lang.ref.WeakReference<Object> player=new java.lang.ref.WeakReference<>(null);
    private static double opacity;
    private static long frameAt;
    private DamageTint(){ }
    public static void render(GuiGraphics g){
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(!RaichiClient.effectiveEnabled("damage_tint")||c.cleanCapture||mc.player==null||!mc.player.isAlive()||mc.player.isSpectator()){opacity=0;frameAt=0;player.clear();return;}
        if(player.get()!=mc.player){player=new java.lang.ref.WeakReference<>(mc.player);opacity=0;frameAt=0;}
        double health=mc.player.getHealth()+(c.damageTintAbsorption?mc.player.getAbsorptionAmount():0);
        double threshold=Math.max(1,mc.player.getMaxHealth()*c.damageTintThreshold);
        double target=Math.clamp(1-health/threshold,0,1)*c.damageTintOpacity;
        long now=System.nanoTime();double dt=frameAt==0?1.0/60:Math.clamp((now-frameAt)/1_000_000_000.0,0,.1);frameAt=now;
        opacity=c.reducedMotion?target:opacity+(target-opacity)*(1-Math.exp(-dt*18));
        if(opacity<.003)return;
        int w=mc.getWindow().getGuiScaledWidth(),h=mc.getWindow().getGuiScaledHeight(),edge=Math.max(8,(int)(Math.min(w,h)*c.damageTintWidth));
        int bands=c.hudEffectsPerformanceMode?1:8;
        for(int i=0;i<bands;i++){
            int a=Math.round((float)(opacity*(1-(i+.5)/bands)*(c.damageTintArgb>>>24)));
            int color=(a<<24)|(c.damageTintArgb&0xFFFFFF),outer=edge*i/bands,inner=edge*(i+1)/bands;
            g.fill(outer,outer,w-outer,inner,color);g.fill(outer,h-inner,w-outer,h-outer,color);
            g.fill(outer,inner,inner,h-inner,color);g.fill(w-inner,inner,w-outer,h-inner,color);
        }
    }
}
