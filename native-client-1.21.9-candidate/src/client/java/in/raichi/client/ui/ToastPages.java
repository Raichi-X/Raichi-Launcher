package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ToastLayout;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.List;

/** Focused settings and a labelled local preview; native toast content is retained. */
final class ToastPages {
    private ToastPages(){}
    static int build(StudioSectionScreen screen,String tab,int y){var c=RaichiClient.CONFIG;
        if(tab.equals("Position")){
        y=screen.toggle("Customize native notifications",()->c.enabled("toast_controls"),()->c.setEnabled("toast_controls",!c.enabled("toast_controls")),y);
        y=screen.selector("Screen corner",List.of("TOP_RIGHT","TOP_LEFT","BOTTOM_RIGHT","BOTTOM_LEFT"),()->c.toastAnchor,v->v.toLowerCase(java.util.Locale.ROOT).replace('_',' '),v->c.toastAnchor=v,y);
        y=screen.selector("Slide direction",List.of("SIDE","FROM_TOP","FROM_BOTTOM"),()->c.toastMotion,v->switch(v){case "FROM_TOP"->"From top";case "FROM_BOTTOM"->"From bottom";default->"From side";},v->c.toastMotion=v,y);
        y=screen.slider("Edge spacing",0,32,1,c.toastMargin,v->c.toastMargin=(int)v,v->(int)v+" px",y);
        y=screen.slider("Visible rows",1,5,1,c.toastVisibleSlots,v->c.toastVisibleSlots=(int)v,v->(int)v+" rows",y);
        }else if(tab.equals("Timing")){
        y=screen.toggle("Animate notifications",()->c.toastPlayAnimation,()->c.toastPlayAnimation=!c.toastPlayAnimation,y);
        y=screen.slider("Display duration",.25,4,.05,c.toastDisplayMultiplier,v->c.toastDisplayMultiplier=v,v->String.format(java.util.Locale.ROOT,"%.2f× Minecraft duration",v),y);
        y=screen.slider("Slide duration",1,1200,25,c.toastAnimationMillis,v->c.toastAnimationMillis=v,v->(int)v+" ms",y);
        y=screen.toggle("Smooth slide easing",()->c.toastSmoothAnimation,()->c.toastSmoothAnimation=!c.toastSmoothAnimation,y);
        y=screen.toggle("Notification sounds",()->c.toastSound,()->c.toastSound=!c.toastSound,y);
        y=screen.slider("Recipe icon cycle",100,5000,50,c.toastRecipeCycleMillis,v->c.toastRecipeCycleMillis=v,v->(int)v+" ms",y);
        }else{
        y=screen.toggle("Native background frames",()->c.toastBackground,()->c.toastBackground=!c.toastBackground,y);
        y=screen.toggle("Advancements",()->c.toastAdvancements,()->c.toastAdvancements=!c.toastAdvancements,y);
        y=screen.toggle("New recipes",()->c.toastRecipes,()->c.toastRecipes=!c.toastRecipes,y);
        y=screen.toggle("Tutorial hints",()->c.toastTutorials,()->c.toastTutorials=!c.toastTutorials,y);
        y=screen.toggle("System notifications",()->c.toastSystem,()->c.toastSystem=!c.toastSystem,y);
        y=screen.toggle("Now-playing notification",()->c.toastMusic,()->c.toastMusic=!c.toastMusic,y);
        }
        y=screen.button(()->"Show a native example",()->{screen.client().getToastManager().addToast(new net.minecraft.client.gui.components.toasts.SystemToast(new net.minecraft.client.gui.components.toasts.SystemToast.SystemToastId(),net.minecraft.network.chat.Component.literal("Raichi notification"),net.minecraft.network.chat.Component.literal("Original Minecraft toast preview")));screen.message(c.enabled("toast_controls")&&!c.toastSystem?"System notifications are hidden by your settings":"Native example added");},y);
        return y;
    }
    static void preview(GuiGraphics g,Font font,int x,int y,int w,int h){
        var c=RaichiClient.CONFIG;var anchor=ToastLayout.anchor(c.toastAnchor);int cardW=Math.min(190,Math.max(40,w-16)),cardH=46;
        int cardX=x+(anchor==ToastLayout.Anchor.TOP_LEFT||anchor==ToastLayout.Anchor.BOTTOM_LEFT?8:w-cardW-8);
        int cardY=y+(anchor==ToastLayout.Anchor.BOTTOM_LEFT||anchor==ToastLayout.Anchor.BOTTOM_RIGHT?Math.max(8,h-cardH-16):16);
        StudioGraphics.glassPanel(g,cardX,cardY,cardW,cardH,7,StudioTheme.PANEL,true);
        StudioIcons.draw(g,"Notifications",cardX+9,cardY+12,22,StudioTheme.ACCENT);
        StudioText.draw(g,font,StudioText.fit(font,"Notification example",Math.max(0,cardW-48),true),cardX+40,cardY+9,StudioTheme.TEXT,true);
        StudioText.draw(g,font,StudioText.fit(font,"Original game icons",Math.max(0,cardW-48),false),cardX+40,cardY+27,StudioTheme.MUTED,false);
    }
}
