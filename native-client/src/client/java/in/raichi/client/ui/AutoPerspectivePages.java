package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import java.util.List;

final class AutoPerspectivePages {
    private AutoPerspectivePages(){ }
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Automatic perspective",()->c.enabled("auto_perspective"),()->c.modules.put("auto_perspective",!c.enabled("auto_perspective")),y);
        y=s.selector("Temporary camera",List.of("FIRST_PERSON","THIRD_PERSON_BACK","THIRD_PERSON_FRONT"),()->c.autoPerspectiveTarget,v->switch(v){case "FIRST_PERSON"->"First person";case "THIRD_PERSON_FRONT"->"Third person · front";default->"Third person · back";},v->c.autoPerspectiveTarget=v,y);
        y=s.toggle("While gliding with Elytra",()->c.autoPerspectiveGliding,()->c.autoPerspectiveGliding=!c.autoPerspectiveGliding,y);
        y=s.toggle("While riding",()->c.autoPerspectiveRiding,()->c.autoPerspectiveRiding=!c.autoPerspectiveRiding,y);
        y=s.toggle("While swimming",()->c.autoPerspectiveSwimming,()->c.autoPerspectiveSwimming=!c.autoPerspectiveSwimming,y);
        return s.button(()->"Manual camera changes take priority",()->s.message("Changing perspective yourself suspends this rule until the activity ends"),y);
    }
}
