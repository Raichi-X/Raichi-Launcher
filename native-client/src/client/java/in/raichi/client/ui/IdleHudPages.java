package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.IdleHudController;
import in.raichi.client.tools.IdleHudPolicy;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.List;

/** Focused tabs and an explicitly labelled, independent sample preview. */
final class IdleHudPages {
    private static final IdleHudPolicy DEMO=new IdleHudPolicy();private static final Object DEMO_CONTEXT=new Object();
    private static String scenario="CALM";private static boolean wake=true;
    private IdleHudPages(){ }
    static int build(StudioSectionScreen screen,String tab,int y){var c=RaichiClient.CONFIG;
        if(tab.equals("Timing")){
            y=screen.toggle("Auto-hide native bars · off by default",()->c.enabled("idle_hud"),()->c.setEnabled("idle_hud",!c.enabled("idle_hud")),y);
            y=screen.slider("Idle delay",1,120,.5,c.idleHudDelaySeconds,value->c.idleHudDelaySeconds=value,value->String.format(java.util.Locale.ROOT,"%.1f seconds",value),y);
            y=screen.toggle("Smooth slide & reveal",()->c.idleHudAnimation,()->c.idleHudAnimation=!c.idleHudAnimation,y);
            y=screen.slider("Slide duration",.08,1,.02,c.idleHudAnimationSeconds,value->c.idleHudAnimationSeconds=value,value->Math.round(value*1000)+" ms",y);
            y=screen.button(()->"Reduced motion keeps transitions instant",()->screen.message("Your reduced-motion or HUD performance preference skips the slide. The idle delay is retained."),y);
        }else if(tab.equals("Groups")){
            y=screen.toggle("Keep groups independent",()->c.idleHudSeparate,()->c.idleHudSeparate=!c.idleHudSeparate,y);
            y=screen.toggle("Hide health & armor while calm",()->c.idleHudHealthArmor,()->c.idleHudHealthArmor=!c.idleHudHealthArmor,y);
            y=screen.toggle("Hide food & air while full",()->c.idleHudFoodAir,()->c.idleHudFoodAir=!c.idleHudFoodAir,y);
            y=screen.toggle("Hide hotbar & experience while idle",()->c.idleHudHotbarXp,()->c.idleHudHotbarXp=!c.idleHudHotbarXp,y);
            y=screen.button(()->"Safety conditions keep important bars visible",()->screen.message("Damage, absorption, harmful effects, hunger, submersion, low air, item use and riding keep their relevant bars visible. Menus, chat, F3 and death restore every group."),y);
            y=screen.button(()->"Raichi widgets keep their own visibility",()->screen.message("These controls affect Minecraft's original bars. Your Raichi armor, effects and other widgets retain their independent appearance and visibility."),y);
        }else{
            y=screen.selector("Preview condition",List.of("CALM","LOW_HEALTH","UNDERWATER","USING_ITEM"),()->scenario,value->switch(value){case "LOW_HEALTH"->"Damaged player";case "UNDERWATER"->"Underwater";case "USING_ITEM"->"Using an item";default->"Calm & full";},value->{scenario=value;wake=true;},y);
            y=screen.button(()->"Wake the sample HUD",()->{wake=true;screen.message("Sample groups are visible; your idle delay starts again");},y);
            y=screen.button(()->"Restart the sample preview",()->{DEMO.reset();wake=true;screen.message("Preview reset; Minecraft controls are unchanged");},y);
            y=screen.button(()->IdleHudController.externalProvider()?"External HUD provider keeps control":"Original game icons and callbacks retained",()->screen.message(IdleHudController.externalProvider()?"A known external HUD provider is installed. Use its own visibility controls.":"Native heart, food, armor, item and XP renderers continue to run. The slide is a temporary display scope."),y);
        }return y;
    }
    static void preview(GuiGraphics g,Font font,int x,int y,int w,int h){
        boolean low=scenario.equals("LOW_HEALTH"),water=scenario.equals("UNDERWATER"),use=scenario.equals("USING_ITEM");
        var status=new IdleHudPolicy.Status(low?10:20,20,0,20,20,water?150:300,300,0,3,.5,0,use,water,false,false,false);
        long now=System.nanoTime()/1_000_000;DEMO.update(now,new IdleHudPolicy.Observation(DEMO_CONTEXT,true,wake,status),IdleHudController.settings());wake=false;
        StudioText.draw(g,font,StudioText.fit(font,"Idle HUD · sample conditions",Math.max(0,w-12),true),x+6,y+7,StudioTheme.TEXT,true);
        String[] names={"Health & armor","Food & air","Hotbar & experience"},icons={"Equipment","Effects","Inventory"};
        int rowHeight=Math.max(36,Math.min(68,(h-64)/3));boolean instant=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        for(int i=0;i<3;i++){
            int rowY=y+34+i*rowHeight;if(rowY+rowHeight>y+h-20)break;var group=IdleHudPolicy.Group.values()[i];double visible=DEMO.visibility(group,now,instant);
            StudioText.draw(g,font,StudioText.fit(font,names[i],Math.max(0,w-62),false),x+6,rowY,StudioTheme.MUTED,false);
            String state=visible<=0?"Hidden":visible>=1?"Visible":"Sliding";StudioText.draw(g,font,state,x+w-6-StudioText.width(font,state),rowY,StudioTheme.FAINT,false);
            StudioText.rounded(g,x+6,rowY+20,w-12,Math.max(12,rowHeight-26),4,StudioTheme.FIELD);
            g.enableScissor(x+6,rowY+20,x+w-6,rowY+rowHeight-6);g.pose().pushMatrix();
            try{g.pose().translate(0,(float)((1-visible)*Math.max(12,rowHeight-26)));if(visible>0){StudioIcons.draw(g,icons[i],x+14,rowY+25,16,StudioTheme.ACCENT);StudioText.draw(g,font,StudioText.fit(font,"Original native group",Math.max(0,w-54),false),x+40,rowY+26,StudioTheme.TEXT,false);}}
            finally{g.pose().popMatrix();g.disableScissor();}
        }
        if(h>45)StudioText.draw(g,font,StudioText.fit(font,cue(),Math.max(0,w-12),false),x+6,y+h-16,StudioTheme.FAINT,false);
    }
    private static String cue(){return RaichiClient.CONFIG.enabled("idle_hud")?"Wake to replay your configured idle delay":"Auto-hide is off · every native group is visible";}
}
