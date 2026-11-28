package in.raichi.client.ui;

import in.raichi.client.tools.ChatTools;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.List;

/** Separate searchable page; never filters/removes Minecraft's own chat messages. */
public final class StudioChatHistoryScreen extends StudioScreen {
    private final Screen parent;
    private final SmoothValue scroll=new SmoothValue();
    private List<ChatTools.Entry> entries=List.of();
    private int maxScroll;
    private int selected=-1;
    private boolean barDragging;
    private long frame,toastUntil;
    public StudioChatHistoryScreen(Screen parent){super(Component.literal("Raichi / Chat history"));this.parent=parent;}
    @Override protected void initStudio(){
        StudioNavigation.add(this,parent,width,"Chat",this::addRenderableWidget);
        headerSearch.setHint(Component.literal("Search session messages…"));headerSearch.setResponder(value->{scroll.jump(0);selected=-1;});
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-84,8,72,24).build());
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();scroll.advance(frame==0?0:(now-frame)/1e9,in.raichi.client.RaichiClient.CONFIG.reducedMotion);frame=now;
        StudioIcons.draw(g,"Chat",16,49,24,StudioTheme.ACCENT);StudioText.heading(g,font,"Session chat",49,48);
        StudioText.draw(g,font,"Click a message to copy · signatures and normal chat remain in Minecraft",16,78,StudioTheme.MUTED,false);
        entries=ChatTools.search(headerSearch.getValue());maxScroll=Math.max(0,entries.size()*48-(height-130));scroll.clamp(0,maxScroll);
        if(entries.isEmpty()){StudioText.center(g,font,headerSearch.getValue().isBlank()?"No captured messages yet":"No matching messages",width/2,height/2,StudioTheme.MUTED);}
        g.enableScissor(12,108,width-16,height-18);try{
            int offset=(int)scroll.value();for(int i=0;i<entries.size();i++){int y=110+i*48-offset;if(y+42<108||y>height-18)continue;var entry=entries.get(i);boolean hover=mx>=16&&mx<width-22&&my>=y&&my<y+42;
                StudioText.rounded(g,16,y,width-38,42,7,hover?StudioTheme.SELECTED:StudioTheme.PANEL);
                if(selected==i)StudioText.roundedOutline(g,16,y,width-38,42,7,StudioTheme.ACCENT);
                StudioText.draw(g,font,entry.time(),27,y+6,StudioTheme.ACCENT,true);
                StudioText.draw(g,font,StudioText.fit(font,entry.message().getString(),width-66,false),27,y+23,StudioTheme.TEXT,false);
            }
        }finally{g.disableScissor();}
        if(maxScroll>0)StudioText.scrollbar(g,width-11,108,height-18,(int)scroll.value(),maxScroll);
        if(now<toastUntil){StudioText.rounded(g,width/2-72,height-38,144,26,6,StudioTheme.SELECTED);StudioText.center(g,font,"Message copied",width/2,height-29,StudioTheme.TEXT);}
        for(var child:children())if(child instanceof net.minecraft.client.gui.components.AbstractWidget widget&&!isPresentationChrome(widget))widget.render(g,mx,my,dt);
    }
    private void copy(int index){if(index>=0&&index<entries.size()){selected=index;minecraft.keyboardHandler.setClipboard(entries.get(index).message().getString());toastUntil=System.nanoTime()+1_500_000_000L;}}
    private void dragBar(double y){var m=ScrollbarMetrics.of(108,height-18,(int)scroll.value(),maxScroll,height-126,entries.size()*48);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){
        if(e.button()==0&&e.x()>=width-17&&e.y()>=108&&e.y()<height-18&&maxScroll>0){barDragging=true;dragBar(e.y());return true;}
        if(e.button()==0&&e.x()>=16&&e.x()<width-22&&e.y()>=110&&e.y()<height-18){int index=(int)((e.y()-110+scroll.value())/48);if(index>=0&&index<entries.size()){copy(index);return true;}}return super.studioMouseClicked(e,twice);
    }
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(y>=108){scroll.target(scroll.target()-v*34);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent event){
        if(headerSearch.isFocused()&&event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER){setFocused(null);if(!entries.isEmpty())selected=0;return true;}
        if(!headerSearch.isFocused()&&!entries.isEmpty()){
            int key=event.key();
            if(key==org.lwjgl.glfw.GLFW.GLFW_KEY_DOWN||key==org.lwjgl.glfw.GLFW.GLFW_KEY_UP){selected=Math.clamp(selected+(key==org.lwjgl.glfw.GLFW.GLFW_KEY_DOWN?1:-1),0,entries.size()-1);scroll.target(Math.clamp(selected*48,0,maxScroll));minecraft.getNarrator().saySystemNow(Component.literal(entries.get(selected).message().getString()));return true;}
            if((key==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER||key==org.lwjgl.glfw.GLFW.GLFW_KEY_SPACE)&&selected>=0){copy(selected);return true;}
        }
        return super.keyPressed(event);
    }
    @Override protected void closeStudio(){minecraft.setScreen(parent);}
}
