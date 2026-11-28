package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
final class NativeSurfacePages {
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Custom native menu shade and accent",()->c.enabled("native_theme"),()->c.setEnabled("native_theme",!c.enabled("native_theme")),y);
        y=s.globalColor("Native menu shade",()->c.nativeMenuShadeArgb,v->c.nativeMenuShadeArgb=v,y);
        y=s.globalColor("Native menu accent",()->c.nativeMenuAccentArgb,v->c.nativeMenuAccentArgb=v,y);
        y=s.slider("Native menu shade strength",0,.8,.02,c.nativeMenuShadeAmount,v->c.nativeMenuShadeAmount=v,v->Math.round(v*100)+"%",y);
        return s.button(()->"Scoped to styled native menus; vanilla UI releases the theme",()->s.message("Uses the existing native menu ownership rules. Resource-pack textures, game items and external mod screens keep their original owners."),y);
    }
}
