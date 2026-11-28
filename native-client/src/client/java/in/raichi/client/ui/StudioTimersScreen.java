package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientTimer;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.*;

/** Named timer library, using the same dedicated-page controls and nonblocking feedback. */
public final class StudioTimersScreen extends StudioScreen {
    private record Card(ClientTimer timer,int x,int y,int width,List<RaichiButton> buttons,SmoothValue entrance){}
    private final Screen parent;
    private final List<Card> cards=new ArrayList<>();
    private final List<AbstractWidget> chrome=new ArrayList<>();
    private final SmoothValue scroll=new SmoothValue();
    private StudioEditBox name,minutes;
    private String toast="",removePending="";
    private String editingId="";private RaichiButton createButton;
    private long frameAt,toastUntil,removeUntil;
    private int maxScroll;private boolean barDragging;
    public StudioTimersScreen(Screen parent){super(Component.literal("Raichi / Timers"));this.parent=parent;}
    @Override protected void initStudio(){
        cards.clear();chrome.clear();StudioNavigation.add(this,parent,width,"Timers",this::addChrome);
        addChrome(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-84,8,72,24).build());
        name=new StudioEditBox(font,12,114,width-342,29,Component.literal("Timer name"));name.setMaxLength(32);name.setHint(Component.literal("Name your stopwatch or timer…"));addChrome(name);
        minutes=new StudioEditBox(font,width-322,114,158,29,Component.literal("Minutes, zero for stopwatch"));minutes.setMaxLength(7);minutes.setFilter(value->value.matches("[0-9]*\\.?[0-9]*"));minutes.setHint(Component.literal("Minutes · 0 = stopwatch"));addChrome(minutes);
        createButton=RaichiButton.create(Component.literal("Add timer"),b->create()).bounds(width-154,114,142,29).variant(RaichiButton.Variant.PRIMARY).build();createButton.setIcon("Timers");addChrome(createButton);
        headerSearch.setHint(Component.literal("Find a timer…"));headerSearch.setResponder(value->rebuild());rebuild();
    }
    private <T extends AbstractWidget>T addChrome(T widget){chrome.add(widget);return addRenderableWidget(widget);}
    private void create(){
        if(name.getValue().isBlank()){name.setFocused(true);notify("Enter a timer name");return;}
        if(RaichiClient.CONFIG.timers.stream().noneMatch(t->t.id.equals(editingId))&&RaichiClient.CONFIG.timers.size()>=16){notify("You can keep up to 16 timers");return;}
        try{double value=minutes.getValue().isBlank()?0:Double.parseDouble(minutes.getValue());if(!Double.isFinite(value)||value<0||value>10080)throw new IllegalArgumentException();
            var timer=RaichiClient.CONFIG.timers.stream().filter(t->t.id.equals(editingId)).findFirst().orElse(null);boolean editing=timer!=null;
            if(timer==null){timer=new ClientTimer();RaichiClient.CONFIG.timers.add(timer);}else{timer.elapsedMillis=timer.elapsed();timer.startedAt=System.currentTimeMillis();}
            timer.name=name.getValue();RaichiClient.CONFIG.refreshDefaults();timer.durationSeconds=Math.round(value*60);timer.validate();RaichiClient.CONFIG.save();editingId="";name.setValue("");minutes.setValue("");rebuild();notify(RaichiClient.CONFIG.saveFailed()?"Could not save timer":editing?"Timer updated":timer.durationSeconds==0?"Stopwatch created":"Countdown created");
        }catch(IllegalArgumentException exception){notify("Enter minutes between 0 and 10080");minutes.setFocused(true);}
    }
    private void rebuild(){
        for(var card:cards)for(var button:card.buttons())removeWidget(button);cards.clear();
        int index=0,cw=(width-38)/2;String query=headerSearch.getValue().strip().toLowerCase(Locale.ROOT);
        for(var timer:RaichiClient.CONFIG.timers){if(!timer.name.toLowerCase(Locale.ROOT).contains(query))continue;
            int x=12+index%2*(cw+14),y=164+index/2*175;index++;int bw=(cw-41)/4;
            var start=RaichiButton.create(Component.literal(timer.running?"Pause":"Start"),b->{timer.toggle();RaichiClient.CONFIG.save();}).bounds(x+10,y+91,bw,30).build();start.setIcon("Timers");
            var reset=RaichiButton.create(Component.literal("Reset"),b->{timer.reset();RaichiClient.CONFIG.save();notify(RaichiClient.CONFIG.saveFailed()?"Could not save reset":timer.name+" reset");}).bounds(x+17+bw,y+91,bw,30).build();reset.setIcon("Reset");
            var edit=RaichiButton.create(Component.literal("Edit"),b->{editingId=timer.id;name.setValue(timer.name);minutes.setValue(String.format(Locale.ROOT,"%.2f",timer.durationSeconds/60.0));name.setFocused(true);notify("Edit the name or minutes, then Save timer");}).bounds(x+24+bw*2,y+91,bw,30).build();
            var remove=RaichiButton.create(Component.literal("Remove"),b->{if(timer.id.equals(removePending)&&System.nanoTime()<removeUntil){RaichiClient.CONFIG.timers.remove(timer);RaichiClient.CONFIG.save();removePending="";if(editingId.equals(timer.id)){editingId="";name.setValue("");minutes.setValue("");}rebuild();notify(RaichiClient.CONFIG.saveFailed()?"Could not save removal":"Timer removed");}else{removePending=timer.id;removeUntil=System.nanoTime()+3_000_000_000L;notify("Click Confirm to remove this timer");}}).bounds(x+31+bw*3,y+91,bw,30).build();
            var shortcut=RaichiButton.create(Component.literal(shortcutLabel(timer)),b->minecraft.setScreen(new StudioBindingsScreen(this))).bounds(x+10,y+127,cw-20,27).build();
            shortcut.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Independent timer shortcut "+timer.keySlot+". Bind it in Client bindings; works in game while Timers is enabled.")));shortcut.setTooltipDelay(java.time.Duration.ofMillis(350));
            var entrance=new SmoothValue();entrance.jump(0);entrance.target(1);var card=new Card(timer,x,y,cw,List.of(start,reset,edit,remove,shortcut),entrance);cards.add(card);card.buttons().forEach(this::addRenderableWidget);
        }
        maxScroll=Math.max(0,((index+1)/2)*175-10-(height-192));scroll.clamp(0,maxScroll);
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();double seconds=frameAt==0?0:(now-frameAt)/1e9;frameAt=now;boolean reduced=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        scroll.advance(seconds,reduced);int offset=(int)Math.round(scroll.value());StudioIcons.draw(g,"Timers",12,47,22,StudioTheme.ACCENT);StudioText.heading(g,font,"Stopwatches & timers",44,45);
        StudioText.draw(g,font,"Name each timer, pause or reset it independently. Enable the Timers widget to see them in game.",12,77,StudioTheme.MUTED,false);
        createButton.setMessage(Component.literal(editingId.isBlank()?"Add timer":"Save timer"));for(var widget:chrome)if(widget.visible)widget.render(g,mx,my,dt);
        g.enableScissor(8,158,width-17,height-30);try{for(var card:cards){
            double a=card.entrance().advance(seconds,reduced);int x=card.x(),y=card.y()-offset+(int)Math.round(6*(1-a)),cw=card.width();
            for(int i=0;i<card.buttons().size();i++){var button=card.buttons().get(i);int by=y+(i==4?127:91);button.setY(by);button.visible=by>=158&&by+button.getHeight()<height-30;}
            if(y+165<158||y>height-30)continue;
            StudioText.rounded(g,x,y,cw,165,9,StudioTheme.PANEL);StudioText.roundedOutline(g,x,y,cw,165,9,card.timer().running?StudioTheme.ACCENT:StudioTheme.STROKE);
            StudioIcons.draw(g,"Timers",x+12,y+12,18,StudioTheme.ACCENT);StudioText.draw(g,font,StudioText.fit(font,card.timer().name,cw-54,true),x+40,y+16,StudioTheme.TEXT,true);
            String state=(card.timer().durationSeconds==0?"Stopwatch":"Countdown")+" · "+(card.timer().running?"Running":card.timer().durationSeconds>0&&card.timer().remaining()==0?"Finished":"Paused");
            StudioText.draw(g,font,state,x+12,y+43,StudioTheme.MUTED,false);
            g.pose().pushMatrix();try{g.pose().translate(x+12,y+61);g.pose().scale(1.65f,1.65f);StudioText.draw(g,font,card.timer().display(),0,0,StudioTheme.ACCENT,true);}finally{g.pose().popMatrix();}
            card.buttons().get(0).setMessage(Component.literal(card.timer().running?"Pause":"Start"));card.buttons().get(3).setMessage(Component.literal(card.timer().id.equals(removePending)&&now<removeUntil?"Confirm":"Remove"));
            card.buttons().get(4).setMessage(Component.literal(shortcutLabel(card.timer())));
            for(var button:card.buttons())if(button.visible)button.render(g,mx,my,dt);
        }}finally{g.disableScissor();}
        if(cards.isEmpty()){StudioIcons.draw(g,"Timers",width/2-20,205,40,StudioTheme.ACCENT);StudioText.center(g,font,headerSearch.getValue().isBlank()?"Create your first stopwatch or countdown":"No timers match this search",width/2,263,StudioTheme.MUTED);}
        if(maxScroll>0)StudioText.scrollbar(g,width-10,158,height-30,offset,maxScroll);
        StudioText.draw(g,font,"Timers continue while Minecraft is paused. A completion toast appears once.",12,height-19,StudioTheme.FAINT,false);
        if(now<toastUntil){int w=Math.min(width-24,StudioText.width(font,toast)+24);StudioText.rounded(g,(width-w)/2,height-57,w,26,7,StudioTheme.SELECTED);StudioText.center(g,font,toast,width/2,height-49,StudioTheme.TEXT);}
    }
    private static String shortcutLabel(ClientTimer timer){var key=RaichiClient.TIMER_KEYBINDS.get("timer_slot_"+timer.keySlot);return "Shortcut "+timer.keySlot+" · "+(key==null?"Unbound":key.getTranslatedKeyMessage().getString());}
    private void notify(String text){toast=text;toastUntil=System.nanoTime()+1_800_000_000L;}
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(y>=158){scroll.target(scroll.target()-v*42);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){if(e.button()==0&&maxScroll>0&&e.x()>=width-16&&e.y()>=158&&e.y()<height-30){barDragging=true;dragBar(e.y());return true;}return super.studioMouseClicked(e,twice);}
    private void dragBar(double y){var m=ScrollbarMetrics.of(158,height-30,(int)scroll.value(),maxScroll,height-188,height-188+maxScroll);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent event){if((name.isFocused()||minutes.isFocused())&&event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER){create();return true;}return super.keyPressed(event);}
    @Override protected void closeStudio(){minecraft.setScreen(parent);}
}
