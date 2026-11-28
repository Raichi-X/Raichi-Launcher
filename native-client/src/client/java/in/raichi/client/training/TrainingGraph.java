package in.raichi.client.training;

import in.raichi.client.config.ClientConfig.HudPlacement;
import in.raichi.client.hud.HudAppearance;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.network.chat.Component;
import java.util.List;

/** Fixed bounded trace; unknown ground produces a gap rather than an invented height. */
public final class TrainingGraph {
    private TrainingGraph(){ }
    public static void feedback(GuiGraphics g,HudPlacement p,boolean sample,java.util.function.Function<String,Component> style){
        var c=in.raichi.client.RaichiClient.CONFIG;var mc=Minecraft.getInstance();
        var hit=sample?new JumpTrainingModel.Hit(1,0,false,JumpTrainingModel.Timing.ON_TICK):MovementTraining.model().feedback((int)Math.round(c.trainingFeedbackSeconds*20));
        if(hit==null)return;
        int color=switch(hit.timing()){case EARLY->c.trainingEarlyArgb;case ON_TICK->c.trainingOnTickArgb;case LATE->c.trainingLateArgb;default->p.labelArgb;};
        g.pose().pushMatrix();try{
            g.pose().translate(p.padding,p.padding);g.pose().scale((float)HudAppearance.textSize(p),(float)HudAppearance.textSize(p));
            var line=style.apply(MovementTraining.timing(hit)).copy().withStyle(s->s.withColor(color&0xFFFFFF));
            g.drawString(mc.font,line,0,0,alpha(color,p.textOpacity),p.shadow);
            g.drawString(mc.font,style.apply(sample?"Observed client timing · sample":"Observed client timing"),0,17,alpha(p.labelArgb,p.textOpacity),p.shadow);
        }finally{g.pose().popMatrix();}
    }
    public static void draw(GuiGraphics g,HudPlacement p,boolean sample,java.util.function.Function<String,Component> style){
        var mc=Minecraft.getInstance();float scale=(float)HudAppearance.textSize(p);
        g.pose().pushMatrix();try{
            g.pose().translate(p.padding,p.padding);g.pose().scale(scale,scale);
            g.drawString(mc.font,style.apply(sample?"Ground height · sample":"Height above loaded ground"),0,0,alpha(p.textArgb,p.textOpacity),p.shadow);
            int x=0,y=15,w=180,h=40;
            g.fill(x,y+h,x+w,y+h+1,alpha(p.borderArgb,p.textOpacity*.45));
            List<JumpTrainingModel.Point> points=sample?sample():MovementTraining.model().trace();
            if(points.isEmpty()){g.drawString(mc.font,style.apply("Start a training session"),0,y+12,alpha(p.labelArgb,p.textOpacity),p.shadow);return;}
            double top=1;for(var point:points)if(Double.isFinite(point.height()))top=Math.max(top,Math.ceil(point.height()));
            for(int i=0;i<points.size();i++){
                double value=points.get(i).height();if(!Double.isFinite(value))continue;
                int px=x+i*w/120,py=y+h-(int)Math.round(value/top*(h-1));
                g.fill(px,py,px+2,y+h,alpha(p.labelArgb,p.textOpacity*.35));g.fill(px,py,px+2,py+2,alpha(p.textArgb,p.textOpacity));
            }
            String label=String.format(java.util.Locale.ROOT,"0–%.0f blocks · 6 s",top);
            g.drawString(mc.font,style.apply(label),0,y+h+5,alpha(p.labelArgb,p.textOpacity),p.shadow);
        }finally{g.pose().popMatrix();}
    }
    private static int alpha(int color,double opacity){return color&0xFFFFFF|((int)Math.round(((color>>>24)&255)*Math.max(0,Math.min(1,opacity)))<<24);}
    private static List<JumpTrainingModel.Point> sample(){return java.util.stream.IntStream.range(0,120).mapToObj(i->new JumpTrainingModel.Point(i,Math.max(0,Math.sin(i*.10))*1.2)).toList();}
}
