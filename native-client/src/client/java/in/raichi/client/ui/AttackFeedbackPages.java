package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
final class AttackFeedbackPages {
    private AttackFeedbackPages(){}
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Observed attack damage",()->c.enabled("damage_feedback"),()->c.setEnabled("damage_feedback",!c.enabled("damage_feedback")),y);
        y=s.toggle("Include creatures",()->c.attackFeedbackMobs,()->c.attackFeedbackMobs=!c.attackFeedbackMobs,y);
        y=s.toggle("Observed target names",()->c.attackFeedbackNames,()->c.attackFeedbackNames=!c.attackFeedbackNames,y);
        y=s.slider("Feedback duration",.5,10,.25,c.attackFeedbackSeconds,v->c.attackFeedbackSeconds=v,v->String.format(java.util.Locale.ROOT,"%.2f seconds",v),y);
        y=s.toggle("Confirmed own-kill sound",()->c.enabled("kill_sound"),()->c.setEnabled("kill_sound",!c.enabled("kill_sound")),y);
        y=s.selector("Native sound",in.raichi.client.visual.AttackFeedback.SOUNDS,()->c.killSoundId,v->v.substring(v.indexOf(':')+1).replace('_',' ').replace('.',' '),v->c.killSoundId=v,y);
        y=s.slider("Sound volume",0,1,.02,c.killSoundVolume,v->c.killSoundVolume=v,v->Math.round(v*100)+"%",y);
        y=s.button(()->"Preview selected sound",()->s.message(in.raichi.client.visual.AttackFeedback.play(true)?"Native sound requested":"Sound unavailable in this installation"),y);
        return s.button(()->"Damage needs known health before/after and an own-source event",()->s.message("Kill feedback additionally requires an explicit native death event and observed zero health. Unknown attribution stays silent."),y);
    }
}
