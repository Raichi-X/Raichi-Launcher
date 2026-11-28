package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
/** Explicit local world composition. Native HUD/menu pixels are submitted afterwards. */
final class ScenePages {
    private ScenePages(){}
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("World color transform",()->c.enabled("scene_color"),()->c.setEnabled("scene_color",!c.enabled("scene_color")),y);
        y=s.slider("Brightness",0,2,.02,c.sceneBrightness,v->c.sceneBrightness=v,v->Math.round(v*100)+"%",y);
        y=s.slider("Contrast",0,2,.02,c.sceneContrast,v->c.sceneContrast=v,v->Math.round(v*100)+"%",y);
        y=s.slider("Saturation",0,2,.02,c.sceneSaturation,v->c.sceneSaturation=v,v->Math.round(v*100)+"%",y);
        y=s.slider("Hue rotation",-180,180,5,c.sceneHue,v->c.sceneHue=v,v->Math.round(v)+" degrees",y);
        y=s.toggle("Previous-frame motion effect",()->c.enabled("scene_motion"),()->c.setEnabled("scene_motion",!c.enabled("scene_motion")),y);
        y=s.slider("Previous-frame contribution",0,.8,.02,c.sceneMotionAmount,v->c.sceneMotionAmount=v,v->Math.round(v*100)+"%",y);
        y=s.button(()->"Restore neutral scene values",()->{c.sceneBrightness=c.sceneContrast=c.sceneSaturation=1;c.sceneHue=0;c.sceneMotionAmount=.25;s.rebuildPage("Scene values restored");},y);
        return s.button(()->"Two GPU world frames; HUD stays clear. Reduced motion skips history.",()->s.message("Composes the completed native world, including resource packs and installed renderers. Disable here if a provider supplies its own effect."),y);
    }
}
