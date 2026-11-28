package work.verification;

import in.raichi.client.ui.RaichiButton;
import in.raichi.client.ui.StudioScreen;
import in.raichi.client.ui.StudioValueSlider;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.input.MouseButtonInfo;

/** Exercise native screen input, including the Studio presentation transform. */
final class NativeUiActions {
    private NativeUiActions(){ }
    static Button button(Minecraft mc,String label){
        return mc.screen.children().stream().filter(c->c instanceof Button).map(c->(Button)c)
            .filter(b->b.getX()>=0&&b.active&&b.visible&&b.getMessage().getString().equals(label))
            .findFirst().orElseThrow(()->new AssertionError("No visible enabled page control: "+label));
    }
    static boolean hasButton(Minecraft mc,String label){return mc.screen.children().stream().anyMatch(c->c instanceof Button b&&b.getX()>=0&&b.active&&b.visible&&b.getMessage().getString().equals(label));}
    static AbstractWidget control(Minecraft mc,String id){
        return mc.screen.children().stream().filter(c->c instanceof AbstractWidget).map(c->(AbstractWidget)c)
            .filter(c->c.active&&c.visible&&c.getMessage().getString().equals(id)).findFirst()
            .orElseThrow(()->new AssertionError("No active native control: "+id));
    }
    static EditBox field(Minecraft mc,String label){
        return mc.screen.children().stream().filter(c->c instanceof EditBox).map(c->(EditBox)c)
            .filter(c->c.active&&c.visible&&c.getMessage().getString().equals(label)).findFirst()
            .orElseThrow(()->new AssertionError("No visible enabled field: "+label));
    }
    static RaichiButton navigation(Minecraft mc,String label){
        return mc.screen.children().stream().filter(c->c instanceof RaichiButton).map(c->(RaichiButton)c)
            .filter(b->b.getX()<0&&b.active&&b.visible&&b.getMessage().getString().equals(label))
            .findFirst().orElseThrow(()->new AssertionError("No visible primary navigation control: "+label));
    }
    static StudioValueSlider slider(Minecraft mc,String label){
        return mc.screen.children().stream().filter(c->c instanceof StudioValueSlider).map(c->(StudioValueSlider)c)
            .filter(b->b.active&&b.visible&&(b.getMessage().getString().equals(label)||b.getMessage().getString().startsWith(label+":")))
            .findFirst().orElseThrow(()->new AssertionError("No visible enabled slider: "+label));
    }
    static boolean click(Minecraft mc,AbstractWidget widget){return clickAt(mc,widget.getX()+widget.getWidth()/2.0,widget.getY()+widget.getHeight()/2.0);}
    static boolean clickAt(Minecraft mc,double localX,double localY){
        Screen before=mc.screen;double[] pointer=pointer(before,localX,localY);
        var event=new MouseButtonEvent(pointer[0],pointer[1],new MouseButtonInfo(0,0));
        boolean accepted=before.mouseClicked(event,false);
        if(mc.screen==before)before.mouseReleased(event);
        return accepted;
    }
    static void press(Minecraft mc,String label){if(!click(mc,button(mc,label)))throw new AssertionError("Pointer click was not accepted: "+label);}
    static void sliderFraction(Minecraft mc,String label,double fraction){
        var slider=slider(mc,label);double x=slider.getX()+4+Math.max(0,Math.min(1,fraction))*(slider.getWidth()-8);
        if(!clickAt(mc,x,slider.getY()+37))throw new AssertionError("Slider track did not accept pointer input: "+label);
    }
    static void dragControl(Minecraft mc,AbstractWidget control,double from,double to,int trackY){
        Screen screen=mc.screen;double localStart=control.getX()+5+from*(control.getWidth()-10),localEnd=control.getX()+5+to*(control.getWidth()-10);
        double[] start=pointer(screen,localStart,control.getY()+trackY),end=pointer(screen,localEnd,control.getY()+trackY);
        var down=new MouseButtonEvent(start[0],start[1],new MouseButtonInfo(0,0));
        var moved=new MouseButtonEvent(end[0],end[1],new MouseButtonInfo(0,0));
        if(!screen.mouseClicked(down,false)||!screen.mouseDragged(moved,end[0]-start[0],0))throw new AssertionError("Native slider did not accept drag: "+control.getMessage().getString());
        screen.mouseReleased(moved);
    }
    static boolean scroll(Minecraft mc,double localX,double localY,double amount){
        double[] pointer=pointer(mc.screen,localX,localY);return mc.screen.mouseScrolled(pointer[0],pointer[1],0,amount);
    }
    static boolean key(Minecraft mc,int key){return key(mc,key,0);}
    static boolean key(Minecraft mc,int key,int modifiers){return mc.screen.keyPressed(new KeyEvent(key,0,modifiers));}
    static void keyboardPress(Minecraft mc,String label){
        var button=button(mc,label);mc.screen.setFocused(button);
        if(!key(mc,257))throw new AssertionError("Enter was not accepted: "+label);
    }
    static void keyboardNavigate(Minecraft mc,String label){mc.screen.setFocused(navigation(mc,label));if(!key(mc,257))throw new AssertionError("Enter did not activate primary navigation: "+label);}
    static void resize(Minecraft mc,int width,int height){
        var window=mc.getWindow();
        if(window.getWidth()==width&&window.getHeight()==height)return;
        long handle=window.handle();
        if(org.lwjgl.glfw.GLFW.glfwGetWindowAttrib(handle,org.lwjgl.glfw.GLFW.GLFW_MAXIMIZED)==org.lwjgl.glfw.GLFW.GLFW_TRUE)
            org.lwjgl.glfw.GLFW.glfwRestoreWindow(handle);
        int[] contentWidth={0},contentHeight={0},pixelWidth={0},pixelHeight={0};
        org.lwjgl.glfw.GLFW.glfwGetWindowSize(handle,contentWidth,contentHeight);
        org.lwjgl.glfw.GLFW.glfwGetFramebufferSize(handle,pixelWidth,pixelHeight);
        double ratioX=pixelWidth[0]/(double)Math.max(1,contentWidth[0]),ratioY=pixelHeight[0]/(double)Math.max(1,contentHeight[0]);
        if(!Double.isFinite(ratioX)||ratioX<=0)ratioX=1;
        if(!Double.isFinite(ratioY)||ratioY<=0)ratioY=1;
        window.setWindowed(Math.max(320,(int)Math.round(width/ratioX)),Math.max(240,(int)Math.round(height/ratioY)));
        mc.resizeDisplay();
    }
    private static double[] pointer(Screen screen,double x,double y){
        if(!(screen instanceof StudioScreen studio))return new double[]{x,y};
        double dx=studio.pointerX(1)-studio.pointerX(0);
        if(!Double.isFinite(dx)||dx<=0)throw new AssertionError("Invalid Studio pointer transform");
        double physicalX=(x-studio.pointerX(0))/dx;
        // Use settled body samples so the content/chrome boundary cannot alter
        // the affine transform. Calls occur after the opening motion has settled.
        double y0=studio.pointerY(physicalX,200),y1=studio.pointerY(physicalX,201);
        double physicalY=200+(y-y0)/(y1-y0);
        return new double[]{physicalX,physicalY};
    }
}
