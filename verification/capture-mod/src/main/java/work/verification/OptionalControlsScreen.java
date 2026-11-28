package work.verification;

import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.network.chat.Component;
import net.minecraft.client.input.KeyEvent;
import java.util.ArrayList;
import java.util.List;

/** Exercises original mod widgets in a disposable verification screen. */
public final class OptionalControlsScreen extends Screen {
    public static int clicks;
    private final List<Object> replayButtons=new ArrayList<>();
    public OptionalControlsScreen(){super(Component.literal("Mod control styling"));}
    @Override protected void init(){
        addRenderableWidget(Button.builder(Component.literal("Custom mod action"),b->clicks++).bounds(width/2-100,90,200,20).build());
        try{
            Class<?> type=Class.forName("com.replaymod.lib.de.johni0702.minecraft.gui.element.GuiButton");
            for(String label:List.of("Start recording","Pause recording","Stop recording")){
                Object button=type.getConstructor().newInstance();type.getMethod("setLabel",String.class).invoke(button,label);
                type.getMethod("setSize",int.class,int.class).invoke(button,200,20);
                type.getMethod("onClick",Runnable.class).invoke(button,(Runnable)()->clicks++);replayButtons.add(button);
            }
        }catch(ClassNotFoundException absent){}catch(Exception error){throw new RuntimeException(error);}
    }
    @Override public void render(GuiGraphics g,int mx,int my,float dt){
        g.fillGradient(0,0,width,height,0xFF151824,0xFF282037);
        g.drawCenteredString(font,"Native and extra-mod controls",width/2,52,0xFFF2F3F8);
        super.render(g,mx,my,dt);
        try{
            String base="com.replaymod.lib.de.johni0702.minecraft.gui.";
            Class<?> rendererType=Class.forName(base+"GuiRenderer"),dimension=Class.forName(base+"utils.lwjgl.ReadableDimension"),infoType=Class.forName(base+"RenderInfo");
            Object renderer=Class.forName(base+"MinecraftGuiRenderer").getConstructor(GuiGraphics.class).newInstance(g);
            Object size=Class.forName(base+"utils.lwjgl.Dimension").getConstructor(int.class,int.class).newInstance(200,20);
            for(int i=0;i<replayButtons.size();i++){
                int x=width/2-100,y=125+i*28;Object info=infoType.getConstructor(float.class,int.class,int.class,int.class).newInstance(dt,mx-x,my-y,0);
                g.pose().pushMatrix();try{g.pose().translate(x,y);replayButtons.get(i).getClass().getMethod("draw",rendererType,dimension,infoType).invoke(replayButtons.get(i),renderer,size,info);}finally{g.pose().popMatrix();}
            }
        }catch(ClassNotFoundException absent){}catch(Exception error){throw new RuntimeException(error);}
    }
    public void verifyCallbacks(){
        ((Button)children().getFirst()).onPress(new KeyEvent(257,0,0));
        if(clicks!=1)throw new AssertionError("Standard mod callback changed");
        try{
            Class<?> click=Class.forName("com.replaymod.lib.de.johni0702.minecraft.gui.function.Click");Object event=click.getConstructor(int.class,int.class,int.class,int.class).newInstance(0,0,0,0);
            for(Object button:replayButtons)button.getClass().getMethod("onClick",click).invoke(button,event);
            if(clicks!=1+replayButtons.size())throw new AssertionError("Replay callbacks changed");
        }catch(ClassNotFoundException absent){}catch(Exception error){throw new RuntimeException(error);}
    }
    public int replayButtonCount(){return replayButtons.size();}
}
