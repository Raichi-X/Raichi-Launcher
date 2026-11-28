package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.layout.HudLayoutManager;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.*;

/** Presets and portable player layouts stay inside the same Studio frame. */
public final class StudioProfilesScreen extends StudioScreen {
    private record Card(String name,String description,int x,int y,int width,List<RaichiButton> actions,SmoothValue hover) { }
    private final Screen parent;
    private final List<Card> cards=new ArrayList<>();
    private final List<AbstractWidget> chrome=new ArrayList<>();
    private final SmoothValue scroll=new SmoothValue();
    private StudioEditBox name;
    private RaichiButton presets,saved,save,scope;
    private boolean savedPage,barDragging;
    private boolean completeClient;
    private String renameSource="";
    private String toast="",removePending="";
    private long toastUntil,removeUntil,frameAt;
    private int maxScroll;
    public StudioProfilesScreen(Screen parent){super(Component.literal("Raichi / HUD profiles"));this.parent=parent;}
    @Override protected void initStudio(){
        chrome.clear();cards.clear();StudioNavigation.add(this,parent,width,"Profiles",this::addChrome);
        addChrome(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-84,8,72,24).build());
        var gameProfiles=RaichiButton.create(Component.literal("Launcher profiles"),b->minecraft.setScreen(new LauncherProfilesScreen(this))).bounds(width-250,8,154,24).build();gameProfiles.setIcon("Profiles");gameProfiles.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Live HUD layouts stay here. Switch Minecraft versions or mod setups through a save-and-restart flow.")));addChrome(gameProfiles);
        presets=RaichiButton.create(Component.literal("Presets"),b->{savedPage=false;renameSource="";rebuildCards();}).bounds(12,82,82,23).build();
        saved=RaichiButton.create(Component.literal("My layouts"),b->{savedPage=true;renameSource="";rebuildCards();}).bounds(100,82,96,23).build();
        addChrome(presets);addChrome(saved);
        var servers=RaichiButton.create(Component.literal("Server layouts"),b->minecraft.setScreen(new StudioSectionScreen(parent,"ServerProfiles"))).bounds(202,82,116,23).build();servers.setIcon("Profiles");addChrome(servers);
        var imports=RaichiButton.create(Component.literal("Import layouts"),b->{
            try{int count=RaichiClient.CONFIG.importHudLayouts();savedPage=true;rebuildCards();notifySaved(count==0?"No new layouts in config/hud-layouts":count+" layouts imported");}
            catch(Exception e){notifySaved("Could not import layouts");}
        }).bounds(width-133,82,121,23).build();addChrome(imports);
        scope=RaichiButton.create(Component.literal("HUD only"),b->{completeClient=!completeClient;scope.setMessage(Component.literal(completeClient?"Complete client":"HUD only"));}).bounds(width-324,114,170,27).build();scope.setIcon("Profiles");
        scope.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("HUD only saves placement and appearance. Complete client also saves module settings, crosshair and Raichi bindings.")));addChrome(scope);
        name=new StudioEditBox(font,12,114,Math.max(120,width-344),27,Component.literal("Layout name"));name.setMaxLength(32);name.setHint(Component.literal("Name your current layout…"));addChrome(name);headerSearch.setHint(Component.literal("Filter layouts…"));headerSearch.setResponder(value->rebuildCards());
        save=RaichiButton.create(Component.literal("Save layout"),b->{
            if(name.getValue().isBlank()){name.setFocused(true);notifySaved("Name your layout first");return;}
            if(!renameSource.isBlank()){
                if(!RaichiClient.CONFIG.renameHudLayout(renameSource,name.getValue())){notifySaved("Name is already used or unavailable");return;}
                renameSource="";savedPage=true;rebuildCards();notifySaved("Layout renamed");
            }else{RaichiClient.CONFIG.saveClientLayout(name.getValue(),completeClient);savedPage=true;rebuildCards();notifySaved(RaichiClient.CONFIG.saveFailed()?"Could not save · check config folder access":completeClient?"Complete client profile saved":"Current HUD layout saved");}
        }).bounds(width-146,114,134,27).variant(RaichiButton.Variant.PRIMARY).build();save.setIcon("Save");addChrome(save);
        rebuildCards();
    }
    private <T extends AbstractWidget>T addChrome(T widget){chrome.add(widget);return addRenderableWidget(widget);}
    private int listTop(){return savedPage?153:114;}
    private void rebuildCards(){
        for(var card:cards)for(var action:card.actions())removeWidget(action);
        cards.clear();scroll.jump(0);removePending="";
        presets.setSelected(!savedPage);saved.setSelected(savedPage);name.visible=savedPage;save.visible=savedPage;scope.visible=savedPage;
        List<String> names=savedPage?RaichiClient.CONFIG.savedHudLayouts.keySet().stream().sorted(String.CASE_INSENSITIVE_ORDER).toList():HudLayoutManager.layouts();
        names=names.stream().filter(value->value.toLowerCase(Locale.ROOT).contains(headerSearch.getValue().toLowerCase(Locale.ROOT))).toList();
        int columns=width<800?2:3,gap=10,cw=(width-34-gap*(columns-1))/columns;
        for(int i=0;i<names.size();i++){
            String key=names.get(i);int x=12+i%columns*(cw+gap),y=listTop()+i/columns*(savedPage?173:111);
            var actions=new ArrayList<RaichiButton>();
            var apply=RaichiButton.create(Component.literal(savedPage?"Load layout":"Apply preset"),b->{
                if(savedPage){if(!RaichiClient.CONFIG.applyHudLayout(key)){notifySaved("Layout unavailable");return;}}
                else RaichiClient.LAYOUTS.apply(RaichiClient.CONFIG,key);
                StudioSession.select(null);notifySaved(key+" applied · every widget stays editable");
            }).bounds(x+9,y+69,savedPage?(cw-23)/2:cw-18,24).build();actions.add(apply);
            if(savedPage){
                int aw=(cw-23)/2;
                actions.add(RaichiButton.create(Component.literal("Export"),b->{try{notifySaved(RaichiClient.CONFIG.exportHudLayout(key)==null?"Layout unavailable":"Exported to config/hud-layouts");}catch(Exception e){notifySaved("Could not export layout");}}).bounds(x+13+aw,y+69,aw,24).build());
                actions.add(RaichiButton.create(Component.literal("Duplicate"),b->{String copied=RaichiClient.CONFIG.duplicateHudLayout(key);rebuildCards();notifySaved(copied==null?"Layout unavailable":copied+" created");}).bounds(x+9,y+100,aw,24).build());
                actions.add(RaichiButton.create(Component.literal("Rename"),b->{renameSource=key;name.setValue(key);name.setFocused(true);notifySaved("Enter the new name, then Save name");}).bounds(x+13+aw,y+100,aw,24).build());
                actions.add(RaichiButton.create(Component.literal("Remove"),b->{
                    if(key.equals(removePending)&&System.nanoTime()<removeUntil){RaichiClient.CONFIG.deleteHudLayout(key);rebuildCards();notifySaved("Saved layout removed · current HUD retained");}
                    else{removePending=key;removeUntil=System.nanoTime()+3_000_000_000L;notifySaved("Click Confirm to remove this saved layout");}
                }).bounds(x+9,y+131,cw-18,22).build());
            }
            String description=savedPage?(RaichiClient.CONFIG.savedHudLayouts.get(key).clientSettings==null?"HUD only":"Complete client")+" · "+RaichiClient.CONFIG.savedHudLayouts.get(key).modules.values().stream().filter(Boolean.TRUE::equals).count()+" enabled modules":description(key);
            cards.add(new Card(key,description,x,y,cw,List.copyOf(actions),new SmoothValue()));for(var action:actions)addRenderableWidget(action);
        }
        maxScroll=Math.max(0,listTop()+((names.size()+columns-1)/columns)*(savedPage?173:111)-(height-24));scroll.clamp(0,maxScroll);
    }
    private static String description(String key){return switch(key){
        case "Clean"->"FPS, movement and connected coordinates";
        case "PvP"->"FPS, clicks, key tiles, ping and armor";
        case "Survival"->"Coordinates, direction, biome and equipment";
        case "Streamer","Creator"->"FPS, session and recording status";
        case "Walking only","Movement only"->"A single independent movement indicator";
        case "Compact"->"One compact FPS counter";
        default->"A quiet starting layout with just FPS";
    };}
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();double seconds=frameAt==0?0:(now-frameAt)/1e9;frameAt=now;
        boolean reduced=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        scroll.advance(seconds,reduced);int offset=(int)Math.round(scroll.value());
        g.fill(0,35,width-1,36,StudioTheme.STROKE);StudioIcons.draw(g,"Profiles",12,42,20,StudioTheme.ACCENT);
        StudioText.heading(g,font,StudioPages.title("Profiles"),40,42);StudioText.draw(g,font,StudioPages.description("Profiles"),12,65,StudioTheme.MUTED,false);
        for(var widget:chrome)if(widget.getX()>=0&&widget.visible)widget.render(g,mx,my,dt);
        if(savedPage)save.setMessage(Component.literal(!renameSource.isBlank()?"Save name":RaichiClient.CONFIG.savedHudLayouts.containsKey(name.getValue().trim())?"Overwrite layout":"Save layout"));
        g.enableScissor(8,listTop(),width-14,height-24);
        try{for(var card:cards){
            int y=card.y()-offset;int cardHeight=savedPage?163:101;boolean current=!savedPage&&card.name().equals(RaichiClient.CONFIG.hudProfile);
            card.hover().target(mx>=card.x()&&mx<card.x()+card.width()&&my>=Math.max(listTop(),y)&&my<Math.min(height-24,y+cardHeight)?1:0);
            double a=card.hover().advance(seconds,reduced);
            for(int index=0;index<card.actions().size();index++){var button=card.actions().get(index);button.setY(y+(index<2?69:index<4?100:131));button.visible=button.getY()>=listTop()&&button.getBottom()<=height-24;}
            if(y+cardHeight<listTop()||y>height-24)continue;
            StudioText.rounded(g,card.x(),y,card.width(),cardHeight,7,StudioTheme.blend(current?StudioTheme.SELECTED:StudioTheme.PANEL,StudioTheme.RAISED,a));
            StudioText.roundedOutline(g,card.x(),y,card.width(),cardHeight,7,current?StudioTheme.ACCENT:StudioTheme.blend(StudioTheme.STROKE,0xFF615077,a));
            StudioIcons.draw(g,"Profiles",card.x()+10,y+11,16,StudioTheme.ACCENT);
            StudioText.draw(g,font,fit(card.name(),card.width()-50,true),card.x()+32,y+15,StudioTheme.TEXT,true);
            StudioText.draw(g,font,fit(card.description(),card.width()-20,false),card.x()+10,y+43,StudioTheme.MUTED,false);
            if(savedPage){var remove=card.actions().get(4);remove.setMessage(Component.literal(card.name().equals(removePending)&&now<removeUntil?"Confirm":"Remove"));}
            for(var button:card.actions())if(button.visible)button.render(g,mx,my,dt);
        }}finally{g.disableScissor();}
        if(cards.isEmpty())StudioText.center(g,font,"Your saved layouts will appear here",width/2,listTop()+25,StudioTheme.MUTED);
        StudioText.draw(g,font,savedPage?"Choose HUD only or include your client settings and Raichi bindings":"Presets are starting points. Customize every element afterward.",12,height-15,StudioTheme.MUTED,false);
        if(maxScroll>0){var m=ScrollbarMetrics.of(listTop(),height-24,offset,maxScroll,height-24-listTop(),height-24-listTop()+maxScroll);StudioText.rounded(g,width-9,listTop(),3,height-24-listTop(),1,StudioTheme.STROKE);StudioText.rounded(g,width-9,m.thumbTop(),3,m.thumbHeight(),1,StudioTheme.ACCENT);}
        if(now<toastUntil){int tw=Math.min(width-24,StudioText.width(font,toast)+24);StudioText.rounded(g,(width-tw)/2,height-42,tw,25,6,StudioTheme.SELECTED);StudioText.center(g,font,toast,width/2,height-34,StudioTheme.TEXT);}
    }
    private String fit(String value,int width,boolean bold){if(font.width(StudioText.component(value,bold))<=width)return value;while(value.length()>1&&font.width(StudioText.component(value+"…",bold))>width)value=value.substring(0,value.offsetByCodePoints(value.length(),-1));return value+"…";}
    private void notifySaved(String value){toast=value;toastUntil=System.nanoTime()+1_800_000_000L;}
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(y>=listTop()){scroll.target(scroll.target()-v*42);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){if(e.button()==0&&maxScroll>0&&e.x()>=width-15&&e.y()>=listTop()){barDragging=true;dragBar(e.y());return true;}return super.studioMouseClicked(e,twice);}
    private void dragBar(double y){var m=ScrollbarMetrics.of(listTop(),height-24,(int)scroll.value(),maxScroll,height-24-listTop(),height-24-listTop()+maxScroll);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent event){if(headerSearch.isFocused()&&event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER)return true;return super.keyPressed(event);}
    @Override protected void closeStudio(){minecraft.setScreen(parent);}
}
