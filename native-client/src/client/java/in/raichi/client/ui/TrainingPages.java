package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.training.MovementTraining;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import net.minecraft.network.chat.Component;
import java.util.List;

/** Focused practice controls. Session observations are deliberately outside saved settings. */
final class TrainingPages {
    private TrainingPages(){ }
    static int build(StudioSectionScreen s,String tab,int y){
        var c=RaichiClient.CONFIG;var mc=s.client();
        if(tab.equals("Settings")){
            y=s.toggle("Movement training",()->c.enabled("movement_training"),()->c.modules.put("movement_training",!c.enabled("movement_training")),y);
            y=s.toggle("Include observed hits from creatures",()->c.trainingIncludeMobs,()->c.trainingIncludeMobs=!c.trainingIncludeMobs,y);
            y=s.slider("Jump matching window",1,20,1,c.trainingWindowTicks,v->c.trainingWindowTicks=(int)v,v->Math.round(v)+" client ticks",y);
            y=s.slider("Timing feedback duration",.5,5,.1,c.trainingFeedbackSeconds,v->c.trainingFeedbackSeconds=v,v->String.format(java.util.Locale.ROOT,"%.1f seconds",v),y);
            y=s.globalColor("Early timing color",()->c.trainingEarlyArgb,v->c.trainingEarlyArgb=v,y);
            y=s.globalColor("Same-tick color",()->c.trainingOnTickArgb,v->c.trainingOnTickArgb=v,y);
            y=s.globalColor("Late timing color",()->c.trainingLateArgb,v->c.trainingLateArgb=v,y);
            y=s.toggle("Jump timing widget",()->c.enabled("jump_timing"),()->c.modules.put("jump_timing",!c.enabled("jump_timing")),y);
            y=s.toggle("Session stats widget",()->c.enabled("training_stats"),()->c.modules.put("training_stats",!c.enabled("training_stats")),y);
            y=s.toggle("Ground height graph",()->c.enabled("ground_trace"),()->c.modules.put("ground_trace",!c.enabled("ground_trace")),y);
            y=s.button(()->"Arrange and style training widgets",()->mc.setScreen(new HudEditorScreen(s,"jump_timing","Layout")),y);
        }else if(tab.equals("Session")){
            y=s.availableButton(()->MovementTraining.model().running()?"Pause training":"Start / resume training",()->{if(MovementTraining.model().running())MovementTraining.model().pause();else MovementTraining.start(mc);s.rebuildPage( MovementTraining.model().running()?"Training session started":"Training paused");},()->MovementTraining.available(mc)&&RaichiClient.effectiveEnabled("movement_training"),y);
            y=s.button(()->"Copy session stats",()->{mc.keyboardHandler.setClipboard(MovementTraining.summary());s.message("Training stats copied");},y);
            y=s.button(()->"Reset this session…",()->mc.setScreen(new net.minecraft.client.gui.screens.ConfirmScreen(accepted->{mc.setScreen(s);if(accepted){MovementTraining.model().clear();s.rebuildPage("Session observations cleared");}},Component.literal("Reset training session?"),Component.literal("Clear this session's hit statistics, timing history and ground trace. Saved settings are kept."),Component.literal("Reset session"),Component.literal("Cancel"))),y);
        }else{
            var history=MovementTraining.model().history();
            if(history.isEmpty())return s.button(()->"No hit timing observed in this session",()->s.message("Start a session, then receive a hit while practising manually"),y);
            for(int i=history.size()-1;i>=0;i--){var hit=history.get(i);String label=MovementTraining.timing(hit)+(hit.falling()?" · falling":"");y=s.button(()->label,()->{mc.keyboardHandler.setClipboard(label+" · observed session tick "+hit.tick());s.message("Timing observation copied");},y);}
        }
        return y;
    }
    static void preview(GuiGraphics g,Font font,int x,int y,int width,int height){
        StudioText.draw(g,font,"Your practice session",x,y,StudioTheme.TEXT,false);
        StudioText.draw(g,font,MovementTraining.model().running()?"Recording your own observations":"Paused · start in Session",x,y+25,StudioTheme.MUTED,false);
        int cy=y+58;var stats=MovementTraining.model().stats();
        for(String line:List.of("Hits "+stats.hits()+" · matched "+stats.paired(),"Early "+stats.early()+" · on tick "+stats.onTick()+" · late "+stats.late(),"Falling "+stats.falling()+" · no jump "+stats.missed(),"Streak "+stats.streak()+" · best "+stats.best(),stats.paired()==0?"Mean jump error · no matched hits":String.format(java.util.Locale.ROOT,"Mean error %.2f client ticks",stats.meanAbsoluteError()),"Ground trace: loaded blocks, up to 8 m")){
            StudioText.draw(g,font,StudioText.fit(font,line,width,false),x,cy,StudioTheme.MUTED,false);cy+=24;
        }
        if(height>230)StudioText.draw(g,font,StudioText.fit(font,"No movement or input is automated",width,false),x,y+height-20,StudioTheme.FAINT,false);
    }
}
