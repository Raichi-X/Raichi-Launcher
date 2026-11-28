package in.raichi.client.ui;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.narration.NarrationElementOutput;
import net.minecraft.client.gui.narration.NarratedElementType;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.function.Predicate;
import java.util.function.Supplier;

/** Keyboard/narration entry for an owned canvas control that paints its own surface. */
final class StudioFocusControl extends AbstractWidget {
    final String id;
    private final Runnable focused;
    private final Predicate<KeyEvent> key;
    private final Supplier<String> description;
    StudioFocusControl(String id,int x,int y,int w,int h,Runnable focused,Predicate<KeyEvent> key,Supplier<String> description){
        super(x,y,w,h,Component.literal(id));this.id=id;this.focused=focused;this.key=key;this.description=description;setTabOrderGroup(1);
    }
    @Override protected void renderWidget(GuiGraphics g,int mx,int my,float dt){}
    @Override public boolean mouseClicked(MouseButtonEvent event,boolean twice){return false;}
    @Override public boolean isMouseOver(double x,double y){return false;}
    @Override public void setFocused(boolean value){boolean changed=value&&!isFocused();super.setFocused(value);if(changed)focused.run();}
    @Override public boolean keyPressed(KeyEvent event){return isFocused()&&key.test(event);}
    @Override protected void updateWidgetNarration(NarrationElementOutput output){
        output.add(NarratedElementType.TITLE,description.get());
        output.add(NarratedElementType.USAGE,"Enter or Space activates. Left and Right adjust. Tab moves to the next control.");
    }
}
