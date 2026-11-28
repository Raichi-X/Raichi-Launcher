package in.raichi.client.ui;

import com.mojang.blaze3d.platform.InputConstants;
import in.raichi.client.RaichiClient;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;
import java.util.*;

/** Rebind Raichi actions directly, with conflicts against the actual installed controls. */
public final class StudioBindingsScreen extends StudioScreen {
    private record Row(String id,String name,KeyMapping mapping,String conflicts,int x,int y,List<RaichiButton> controls) { }
    private final Screen parent;
    private final String initialQuery;
    private final List<Row> rows=new ArrayList<>();
    private final SmoothValue scroll=new SmoothValue();
    private String capturing,toast="";
    private int maxScroll;private long frameAt,toastUntil;private boolean barDragging;
    public StudioBindingsScreen(Screen parent){this(parent,"");}
    public StudioBindingsScreen(Screen parent,String query){super(Component.literal("Client key bindings"));this.parent=parent;this.initialQuery=query==null?"":query;}
    @Override protected void initStudio(){
        StudioNavigation.add(this,parent,width,"Bindings",this::addRenderableWidget);
        addRenderableWidget(RaichiButton.create(Component.literal("Minecraft controls"),b->minecraft.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(this,minecraft.options))).bounds(width-254,8,158,24).build());
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-84,8,72,24).build());
        headerSearch.setHint(Component.literal("Find a client binding…"));headerSearch.setValue(initialQuery);headerSearch.setResponder(query->rebuild());rebuild();
    }
    private static String bindingName(String id){
        if(id.startsWith("debug_"))return in.raichi.client.debug.DebugControls.label(id);
        if(id.startsWith("timer_slot_")){int slot=Integer.parseInt(id.substring("timer_slot_".length()));var timer=RaichiClient.CONFIG.timers.stream().filter(t->t.keySlot==slot).findFirst().orElse(null);return "Timer "+slot+(timer==null?" · unused":" · "+timer.name);}
        if(id.equals("recording_marker"))return "Add replay event marker";
        if(id.equals("waypoint_picker"))return "Open waypoint quick picker";
        if(id.equals("emote"))return "Open emote wheel";
        if(id.equals("inventory_lock"))return "Lock / unlock hovered slot";
        if(id.startsWith("chat_template_"))return "Prepare quick message "+(Integer.parseInt(id.substring("chat_template_".length()))+1);
        return "Zoom";
    }
    private void rebuild(){
        for(var row:rows)for(var b:row.controls())removeWidget(b);rows.clear();int index=0,cw=(width-42)/2;
        for(var entry:RaichiClient.clientKeyMappings().entrySet()){
            String id=entry.getKey();var key=entry.getValue();var module=RaichiClient.MODULES.get(id);
            String name=id.equals("studio")?"Open client Studio":id.equals("editor")?"Open HUD editor":module==null?bindingName(id):module.name();
            String conflicts=conflicts(key),keyName=key.getTranslatedKeyMessage().getString();
            if(!(name+" "+keyName+" "+conflicts).toLowerCase(Locale.ROOT).contains(headerSearch.getValue().strip().toLowerCase(Locale.ROOT)))continue;
            int x=12+index%2*(cw+14),y=104+index/2*136;index++;
            var assign=RaichiButton.create(Component.literal(keyName),b->{capturing=id;setFocused(null);}).bounds(x+12,y+73,cw-116,30).build();assign.setIcon("Bindings");
            assign.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(conflicts.isBlank()?"Choose a key or mouse button":"Shared with: "+conflicts)));
            var reset=RaichiButton.create(Component.literal("Reset"),b->assign(id,key.getDefaultKey())).bounds(x+cw-94,y+73,82,30).build();reset.setIcon("Reset");
            var controls=List.of(assign,reset);controls.forEach(this::addRenderableWidget);rows.add(new Row(id,name,key,conflicts,x,y,controls));
        }
        maxScroll=Math.max(0,((index+1)/2)*136-10-(height-133));scroll.clamp(0,maxScroll);
    }
    private String conflicts(KeyMapping mapping){
        var key=KeyBindingHelper.getBoundKeyOf(mapping);if(key.equals(InputConstants.UNKNOWN))return "";
        var names=new ArrayList<>(Arrays.stream(minecraft.options.keyMappings).filter(other->other!=mapping&&KeyBindingHelper.getBoundKeyOf(other).equals(key))
            .map(other->Component.translatable(other.getName()).getString()).distinct().toList());
        if(mapping.getName().startsWith("key.raichi.debug_")&&key.getType()==InputConstants.Type.KEYSYM){
            if(key.getValue()==GLFW.GLFW_KEY_F3)names.add("Minecraft's original F3 controls");
            if(key.getValue()==GLFW.GLFW_KEY_F1)names.add("Minecraft's hide-interface key");
        }
        return String.join(", ",names);
    }
    private void assign(String id,InputConstants.Key key){
        var mapping=RaichiClient.clientKeyMappings().get(id);if(mapping==null)return;
        mapping.setKey(key);KeyMapping.resetMapping();minecraft.options.save();capturing=null;
        toast="Binding saved in Minecraft controls";toastUntil=System.nanoTime()+1_800_000_000L;rebuild();
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();scroll.advance(frameAt==0?0:(now-frameAt)/1e9,RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode);frameAt=now;int offset=(int)Math.round(scroll.value());
        StudioIcons.draw(g,"Bindings",12,48,22,StudioTheme.ACCENT);StudioText.heading(g,font,"Client bindings",44,45);
        StudioText.draw(g,font,"Your real Minecraft controls. Conflicts are shown without changing another mod's keys.",12,76,StudioTheme.MUTED,false);
        g.enableScissor(8,100,width-18,height-29);
        try{for(var row:rows){int y=row.y()-offset,cw=(width-42)/2,x=row.x();
            for(var b:row.controls()){b.setY(y+73);b.visible=y+73>=100&&y+103<height-29;}
            if(y+126<100||y>height-29)continue;
            StudioText.rounded(g,x,y,cw,126,9,StudioTheme.PANEL);StudioText.roundedOutline(g,x,y,cw,126,9,StudioTheme.STROKE);
            StudioIcons.draw(g,row.id().equals("studio")||row.id().equals("editor")?"Studio":row.id(),x+12,y+13,20,StudioTheme.ACCENT);
            StudioText.draw(g,font,StudioText.fit(font,row.name(),cw-58,true),x+43,y+16,StudioTheme.TEXT,true);
            boolean conflict=!row.conflicts().isBlank();String status=conflict?"Shared with: "+row.conflicts():"Independent binding";
            StudioText.draw(g,font,StudioText.fit(font,status,cw-24,false),x+12,y+46,conflict?0xFFE9C78F:StudioTheme.MUTED,false);
            for(var b:row.controls())if(b.visible)b.render(g,mx,my,dt);
        }}finally{g.disableScissor();}
        for(var child:children())if(child instanceof RaichiButton b&&b.getY()<36)b.render(g,mx,my,dt);
        if(maxScroll>0)StudioText.scrollbar(g,width-10,100,height-29,offset,maxScroll);
        StudioText.draw(g,font,rows.size()+" client bindings · Escape cancels capture · Delete clears a binding",12,height-19,StudioTheme.FAINT,false);
        if(rows.isEmpty())StudioText.center(g,font,"No matching client controls",width/2,160,StudioTheme.MUTED);
        if(now<toastUntil){int w=StudioText.width(font,toast)+26;StudioText.rounded(g,(width-w)/2,height-59,w,27,7,StudioTheme.SELECTED);StudioText.center(g,font,toast,width/2,height-51,StudioTheme.TEXT);}
        if(capturing!=null){
            g.fill(0,40,width,height-1,0xA008080D);int w=420,x=(width-w)/2,y=height/2-62;
            StudioText.rounded(g,x,y,w,124,12,StudioTheme.PANEL);StudioText.roundedOutline(g,x,y,w,124,12,StudioTheme.ACCENT);
            StudioText.center(g,font,"Press a key or mouse button",width/2,y+31,StudioTheme.TEXT);
            StudioText.center(g,font,"Escape cancels · Delete / Backspace unbinds",width/2,y+58,StudioTheme.MUTED);
            StudioText.center(g,font,"Other Minecraft and mod bindings remain yours",width/2,y+87,StudioTheme.FAINT);
        }
    }
    @Override public boolean keyPressed(KeyEvent event){
        if(capturing!=null){if(event.key()==GLFW.GLFW_KEY_ESCAPE){capturing=null;return true;}
            assign(capturing,event.key()==GLFW.GLFW_KEY_DELETE||event.key()==GLFW.GLFW_KEY_BACKSPACE?InputConstants.UNKNOWN:InputConstants.getKey(event));return true;}
        return super.keyPressed(event);
    }
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){
        if(capturing!=null){assign(capturing,InputConstants.Type.MOUSE.getOrCreate(e.button()));return true;}
        if(e.button()==0&&maxScroll>0&&e.x()>=width-16&&e.y()>=100&&e.y()<height-29){barDragging=true;dragBar(e.y());return true;}
        if(e.y()>36&&(e.y()<100||e.y()>=height-29))return false;return super.studioMouseClicked(e,twice);
    }
    private void dragBar(double y){var m=ScrollbarMetrics.of(100,height-29,(int)scroll.value(),maxScroll,height-129,height-129+maxScroll);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(capturing!=null)return true;if(y>=100&&y<height-29){scroll.target(scroll.target()-v*48);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override protected void closeStudio(){if(capturing!=null){capturing=null;return;}minecraft.setScreen(parent);}
}
