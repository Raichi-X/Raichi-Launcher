package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.hud.WidgetPresentation;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.*;

/** Spacious shared library presentation, using the existing module/config APIs. */
abstract class StudioCatalogScreen extends StudioScreen {
    private record Entry(String id,String title,String description,String group) { }
    private record Card(Entry entry,int x,int y,int width,List<RaichiButton> actions,SmoothValue hover) { }
    private final Screen parent;
    private final boolean widgets;
    private final String initialQuery;
    private final List<Card> cards=new ArrayList<>();
    private final List<AbstractWidget> chrome=new ArrayList<>();
    private final List<RaichiButton> tabs=new ArrayList<>();
    private RaichiButton statusFilter,sortOrder;
    private List<String> allGroups=List.of();
    private final SmoothValue scroll=new SmoothValue();
    private String category="All";
    private String status="All states",sort="Default order";
    private static final List<String> STATES=List.of("All states","Enabled only","Disabled only"),SORTS=List.of("Default order","Name: A–Z","Enabled first");
    private int top,maxScroll,totalCount;
    private long frameAt,filteredAt;
    private boolean barDragging;
    private static final int CARD_HEIGHT=StudioCatalogLayout.CARD_HEIGHT;
    protected StudioCatalogScreen(Screen parent,boolean widgets,String query){super(Component.literal(widgets?"Raichi / Widgets":"Raichi / Modules"));this.parent=parent;this.widgets=widgets;initialQuery=query;}
    private String page(){return widgets?"Widgets":"Modules";}
    @Override protected void initStudio(){
        cards.clear();chrome.clear();tabs.clear();StudioNavigation.add(this,parent,width,page(),this::addChrome);
        var editor=RaichiButton.create(Component.literal("Edit HUD"),b->minecraft.setScreen(new HudEditorScreen(this))).bounds(width-206,8,110,24).variant(RaichiButton.Variant.PRIMARY).build();editor.setIcon("Layout");addChrome(editor);
        addChrome(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-84,8,72,24).build());
        category=widgets?StudioSession.category():StudioSession.moduleCategory();
        headerSearch.setHint(Component.literal(widgets?"Find a HUD widget…":"Find a client feature…"));
        headerSearch.setX(47);headerSearch.setY(112);headerSearch.setWidth(Math.max(180,width-400));headerSearch.setHeight(32);
        headerSearch.setValue(initialQuery!=null?initialQuery:widgets?StudioSession.query():StudioSession.moduleQuery());
        headerSearch.setResponder(value->{if(widgets)StudioSession.query(value);else StudioSession.moduleQuery(value);rebuildCards();});
        statusFilter=RaichiButton.create(Component.literal(status),b->choose(width-332,150,144,STATES,status,value->value,value->{status=value;rebuildCards();})).bounds(width-332,112,144,32).build();statusFilter.setIcon("Filter");addChrome(statusFilter);
        sortOrder=RaichiButton.create(Component.literal(sort),b->choose(width-176,150,152,SORTS,sort,value->value,value->{sort=value;rebuildCards();})).bounds(width-176,112,152,32).build();sortOrder.setIcon("Sort");addChrome(sortOrder);
        allGroups=widgets?List.of("All","Performance","Location","Movement","Input","Equipment","Services"):List.of("All","Favorites","HUD","Gameplay","Visuals","Client");
        List<String> groups=allGroups;
        if(!allGroups.contains(category))category="All";int x=24,y=160;
        for(String group:groups){
            int tabWidth=Math.max(50,Math.min(142,font.width(StudioText.component(group,true))+26));if(x+tabWidth>width-24){x=24;y+=34;}
            var tab=RaichiButton.create(Component.literal(group),b->selectCategory(group)).bounds(x,y,tabWidth,27).variant(RaichiButton.Variant.NAV).build();
            tabs.add(tab);addChrome(tab);x+=tabWidth+6;
        }
        top=y+76;rebuildCards();
    }
    private void selectCategory(String group){
        if(category.equals(group))return;category=group;
        if(widgets)StudioSession.category(group);else StudioSession.moduleCategory(group);
        rebuildCards();
    }
    private <T extends AbstractWidget>T addChrome(T widget){chrome.add(widget);return addRenderableWidget(widget);}
    private List<Entry> entries(){
        List<Entry> result;
        if(!widgets)result=RaichiClient.MODULES.search(category.equals("Favorites")?"Favorites":"All",headerSearch.getValue()).stream()
            .filter(m->category.equals("All")||category.equals("Favorites")||category.equals(StudioNavigation.categoryForModule(m.id())))
            .map(m->new Entry(m.id(),m.name(),m.description(),StudioNavigation.categoryForModule(m.id()))).toList();
        else {String query=headerSearch.getValue().strip().toLowerCase(Locale.ROOT);
        result=RaichiClient.HUD.widgets().stream()
            .map(w->{var m=RaichiClient.MODULES.get(w.id());return new Entry(w.id(),w.label(),m==null?"Independent position, size and appearance":m.description(),WidgetPresentation.category(w.id()));})
            .filter(e->category.equals("All")||category.equals(e.group())).filter(e->(e.title()+" "+e.description()+" "+e.group()).toLowerCase(Locale.ROOT).contains(query)).toList();}
        var stream=result.stream().filter(entry->status.equals("All states")||RaichiClient.CONFIG.enabled(entry.id())==status.equals("Enabled only"));
        if(sort.equals("Name: A–Z"))stream=stream.sorted(Comparator.comparing(Entry::title,String.CASE_INSENSITIVE_ORDER));
        else if(sort.equals("Enabled first"))stream=stream.sorted(Comparator.<Entry,Boolean>comparing(entry->!RaichiClient.CONFIG.enabled(entry.id())).thenComparing(Entry::title,String.CASE_INSENSITIVE_ORDER));
        return stream.toList();
    }
    private void rebuildCards(){
        for(var card:cards)for(var action:card.actions())removeWidget(action);cards.clear();scroll.jump(0);filteredAt=System.nanoTime();
        var entries=entries();totalCount=widgets?RaichiClient.HUD.widgets().size():RaichiClient.MODULES.all().size();
        var layout=StudioCatalogLayout.of(width,height,top);int cw=layout.cardWidth();
        for(int i=0;i<entries.size();i++){
            var entry=entries.get(i);int x=layout.x(i),y=layout.y(i);
            var enabled=RaichiButton.create(Component.literal(widgets?"Show on HUD":"Enabled"),b->{boolean on=!RaichiClient.CONFIG.enabled(entry.id());RaichiClient.CONFIG.setEnabled(entry.id(),on);if(widgets){RaichiClient.CONFIG.placement(entry.id()).hidden=false;RaichiClient.CONFIG.save();}if(!status.equals("All states")||sort.equals("Enabled first"))rebuildCards();}).bounds(x+cw-62,y+17,48,30).build();
            enabled.setToggle(()->RaichiClient.CONFIG.enabled(entry.id()));enabled.active=RaichiClient.POLICY.allowed(entry.id());
            enabled.setCompactToggle(true);
            enabled.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(entry.title()+" · "+(enabled.active?entry.description():"Unavailable under the current server policy"))));
            var settings=RaichiButton.create(Component.literal("Settings"),b->{RaichiClient.CONFIG.touchModule(entry.id());minecraft.setScreen(widgets?new HudEditorScreen(this,entry.id(),"Properties"):ModuleSettingsScreen.forModule(this,entry.id()));}).bounds(x+cw-119,y+CARD_HEIGHT-38,105,28).variant(RaichiButton.Variant.NAV).build();settings.setIcon("Properties");settings.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Open "+entry.title()+" settings")));
            var actions=new ArrayList<RaichiButton>(List.of(enabled,settings));
            if(!widgets){var favorite=RaichiButton.create(Component.literal(""),b->{RaichiClient.CONFIG.toggleFavorite(entry.id());if(category.equals("Favorites"))rebuildCards();}).bounds(x+14,y+CARD_HEIGHT-38,28,28).variant(RaichiButton.Variant.NAV).build();favorite.setIcon("Favorite");favorite.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Save "+entry.title()+" to favorites")));actions.add(favorite);}
            cards.add(new Card(entry,x,y,cw,List.copyOf(actions),new SmoothValue()));for(var action:actions)addRenderableWidget(action);
        }
        for(var tab:tabs)tab.setSelected(tab.getMessage().getString().equals(category));
        if(statusFilter!=null){statusFilter.setMessage(Component.literal(status));statusFilter.setSelected(!status.equals("All states"));}
        if(sortOrder!=null){sortOrder.setMessage(Component.literal(sort));sortOrder.setSelected(!sort.equals("Default order"));}
        maxScroll=layout.maxScroll(entries.size());scroll.clamp(0,maxScroll);
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();double seconds=frameAt==0?0:(now-frameAt)/1e9;frameAt=now;boolean reduced=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        scroll.advance(seconds,reduced);double progress=reduced?1:Math.min(1,(now-filteredAt)/160_000_000.0);int offset=(int)Math.round(scroll.value()-6*(1-progress));
        StudioText.heading(g,font,widgets?"Widget library":"All features",24,53);
        StudioText.draw(g,font,widgets?"Choose the information that belongs on your screen.":"Discover and configure your client features.",24,83,StudioTheme.MUTED,false);
        long enabled=widgets?RaichiClient.HUD.widgets().stream().filter(widget->RaichiClient.CONFIG.enabled(widget.id())).count():RaichiClient.MODULES.all().stream().filter(module->RaichiClient.CONFIG.enabled(module.id())).count();
        String summary=totalCount+" "+(widgets?"widgets":"features")+" · "+enabled+" enabled";
        StudioText.draw(g,font,summary,width-24-StudioText.width(font,summary),83,StudioTheme.FAINT,false);
        String groupTitle=category.equals("All")?widgets?"All widgets":"All client features":category;
        StudioText.sectionHeading(g,font,groupTitle,24,top-30);
        String results=cards.size()+" "+(cards.size()==1?"result":"results");
        StudioText.draw(g,font,results,width-40-StudioText.width(font,results),top-27,StudioTheme.FAINT,false);
        var animated=g instanceof StudioGraphics sg?sg:null;float opacity=animated==null?1:animated.opacity();if(animated!=null)animated.opacity(opacity*(float)(1-Math.pow(1-progress,3)));
        g.enableScissor(8,top,width-18,height-28);
        try{for(var card:cards){
            int x=card.x(),y=card.y()-offset,w=card.width();
            for(int i=0;i<card.actions().size();i++){var action=card.actions().get(i);action.setY(y+(i==0?17:CARD_HEIGHT-38));action.visible=action.getY()>=top&&action.getBottom()<=height-28;}
            if(y+CARD_HEIGHT<top||y>height-28)continue;
            card.hover().target(mx>=x&&mx<x+w&&my>=Math.max(top,y)&&my<Math.min(height-28,y+CARD_HEIGHT)?1:0);double hover=card.hover().advance(seconds,reduced);
            StudioText.rounded(g,x,y,w,CARD_HEIGHT,10,StudioTheme.blend(StudioTheme.PANEL,StudioTheme.CARD_HOVER,hover));StudioText.roundedOutline(g,x,y,w,CARD_HEIGHT,10,StudioTheme.alpha(StudioTheme.blend(StudioTheme.STROKE,StudioTheme.ACCENT,hover*.38),(int)(48+80*hover)));
            int iconColor=StudioIcons.accent(card.entry().id());
            StudioText.rounded(g,x+16,y+16,36,36,9,StudioTheme.alpha(iconColor,(int)(24+16*hover)));
            if(card.entry().id().equals("armor"))g.renderItem(new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.DIAMOND_CHESTPLATE),x+26,y+26);
            else if(card.entry().id().equals("potions"))g.blitSprite(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED,net.minecraft.client.gui.Gui.getMobEffectSprite(net.minecraft.world.effect.MobEffects.SPEED),x+25,y+25,18,18);
            else StudioIcons.draw(g,card.entry().id(),x+23,y+23,22,StudioTheme.blend(iconColor,StudioTheme.TEXT,hover*.25));
            StudioText.sectionHeading(g,font,StudioText.fitNavigation(font,card.entry().title(),w-134),x+64,y+25);
            StudioText.paragraph(g,font,card.entry().description(),x+16,y+69,w-32,2,18,StudioTheme.MUTED);
            card.actions().get(0).active=RaichiClient.POLICY.allowed(card.entry().id());if(card.actions().size()>2)card.actions().get(2).setSelected(RaichiClient.CONFIG.favorite(card.entry().id()));
            for(var action:card.actions())if(action.visible)action.render(g,mx,my,dt);
        }}finally{g.disableScissor();if(animated!=null)animated.opacity(opacity);}
        for(var widget:chrome)if(widget.getX()>=0&&widget.visible)widget.render(g,mx,my,dt);
        if(cards.isEmpty()){StudioIcons.draw(g,"Search",width/2-16,top+40,32,StudioTheme.FAINT);StudioText.center(g,font,"No matching "+(widgets?"widgets":"features"),width/2,top+86,StudioTheme.TEXT);StudioText.center(g,font,"Try another search, category or state",width/2,top+108,StudioTheme.MUTED);}
        StudioText.draw(g,font,widgets?"Each widget has its own appearance and placement.":"Your preferences are saved as you make changes.",24,height-21,StudioTheme.FAINT,false);
        if(maxScroll>0){String hint="Page Up / Down to browse";StudioText.draw(g,font,hint,width-24-StudioText.width(font,hint),height-21,StudioTheme.FAINT,false);}
        if(maxScroll>0)StudioText.scrollbar(g,width-10,top,height-28,offset,maxScroll);
    }
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(y>=top&&y<height-28){scroll.target(scroll.target()-v*52);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){
        if(e.button()==0&&maxScroll>0&&e.x()>=width-16&&e.y()>=top&&e.y()<height-28){barDragging=true;dragBar(e.y());return true;}
        // The whole card's content is a settings target. Switches and favorites
        // retain their own distinct hit areas and never change on a card click.
        if(e.button()==0&&e.y()>=top&&e.y()<height-28){
            double progress=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode?1:Math.min(1,(System.nanoTime()-filteredAt)/160_000_000.0);
            int offset=(int)Math.round(scroll.value()-6*(1-progress));
            for(var card:cards){int y=card.y()-offset;
                if(e.x()>=card.x()&&e.x()<card.x()+card.width()&&e.y()>=y&&e.y()<y+CARD_HEIGHT
                    &&card.actions().stream().noneMatch(action->action.visible&&action.isMouseOver(e.x(),e.y()))){
                    RaichiClient.CONFIG.touchModule(card.entry().id());
                    minecraft.setScreen(widgets?new HudEditorScreen(this,card.entry().id(),"Properties"):ModuleSettingsScreen.forModule(this,card.entry().id()));return true;
                }
            }
        }
        return super.studioMouseClicked(e,twice);
    }
    private void dragBar(double y){var m=ScrollbarMetrics.of(top,height-28,(int)scroll.value(),maxScroll,height-28-top,height-28-top+maxScroll);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent e){
        if(headerSearch.isFocused()&&e.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER)return true;
        if(!headerSearch.isFocused()&&!hasChoicePopup()&&maxScroll>0){
            int key=e.key();
            if(key==org.lwjgl.glfw.GLFW.GLFW_KEY_PAGE_DOWN||key==org.lwjgl.glfw.GLFW.GLFW_KEY_PAGE_UP){scroll.target(scroll.target()+(key==org.lwjgl.glfw.GLFW.GLFW_KEY_PAGE_DOWN?1:-1)*Math.max(StudioCatalogLayout.ROW_STEP,height-28-top-24));scroll.clamp(0,maxScroll);return true;}
            if(key==org.lwjgl.glfw.GLFW.GLFW_KEY_HOME||key==org.lwjgl.glfw.GLFW.GLFW_KEY_END){scroll.target(key==org.lwjgl.glfw.GLFW.GLFW_KEY_HOME?0:maxScroll);return true;}
        }
        return super.keyPressed(e);
    }
    @Override protected void closeStudio(){minecraft.setScreen(parent);}
}
