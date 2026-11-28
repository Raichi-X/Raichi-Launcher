package in.raichi.client.compat;

import in.raichi.client.RaichiClient;
import in.raichi.client.ui.*;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import java.lang.reflect.Method;
import java.util.Map;
import java.util.WeakHashMap;

/** Adapter for Replay Mod's own jGui buttons. Changes drawing only. */
public final class ReplayButtonPresentation {
    private record Key(String name){}
    private static final ClassValue<Map<String,Method>> METHODS=new ClassValue<>(){
        protected Map<String,Method> computeValue(Class<?> type){return new java.util.concurrent.ConcurrentHashMap<>();}
    };
    private static final Map<Object,SmoothValue> HOVER=new WeakHashMap<>();
    private static final Map<Object,Long> FRAMES=new WeakHashMap<>();
    private static long rendered;
    private ReplayButtonPresentation(){}
    private static Object call(Object value,String name)throws ReflectiveOperationException{
        Method method=METHODS.get(value.getClass()).get(name);
        if(method==null){method=value.getClass().getMethod(name);METHODS.get(value.getClass()).put(name,method);}
        return method.invoke(value);
    }
    private static int number(Object value,String name)throws ReflectiveOperationException{return ((Number)call(value,name)).intValue();}
    public static boolean render(Object button,Object renderer,Object size,Object info){
        var c=RaichiClient.CONFIG;if(c.vanillaLook||!c.premiumGameButtons||!c.styleVanillaMenus)return false;
        try{
            String label=(String)call(button,"getLabel");
            if(label==null||label.isBlank()||call(button,"getTexture")!=null)return false;
            int width=number(size,"getWidth"),height=number(size,"getHeight");
            if(width<12||height<12)return false;
            var g=(GuiGraphics)call(renderer,"getContext");var offset=call(renderer,"getOpenGlOffset");
            int x=number(offset,"getX"),y=number(offset,"getY");
            boolean enabled=Boolean.TRUE.equals(call(button,"isEnabled"));
            boolean hot=enabled&&number(info,"getMouseX")>=0&&number(info,"getMouseY")>=0
                &&number(info,"getMouseX")<width&&number(info,"getMouseY")<height;
            long now=System.nanoTime(),previous=FRAMES.getOrDefault(button,now);FRAMES.put(button,now);
            var hover=HOVER.computeIfAbsent(button,key->new SmoothValue());hover.target(hot?1:0);
            double amount=hover.advance((now-previous)/1e9,c.reducedMotion||c.hudEffectsPerformanceMode);
            var kind=MenuButtonVisuals.Kind.QUIET;
            StudioText.rounded(g,x,y,width,height,5,MenuButtonVisuals.surface(kind,enabled,amount));
            StudioText.roundedOutline(g,x,y,width,height,5,MenuButtonVisuals.stroke(kind,enabled,amount));
            var font=Minecraft.getInstance().font;
            var text=NativeMenuText.fit(font,net.minecraft.network.chat.Component.literal(label),Math.max(0,width-8),true);
            g.enableScissor(x+4,y,x+width-4,y+height);
            try{g.drawString(font,text,x+(width-font.width(text))/2,y+(height-10)/2,MenuButtonVisuals.text(kind,enabled),false);}
            finally{g.disableScissor();}
            rendered++;return true;
        }catch(ReflectiveOperationException|ClassCastException|LinkageError ex){return false;}
    }
    public static long rendered(){return rendered;}
}
