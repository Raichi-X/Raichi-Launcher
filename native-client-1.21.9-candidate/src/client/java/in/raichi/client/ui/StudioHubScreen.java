package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.hud.HudAppearance;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Focused destinations and a complete library, with a live HUD canvas and inspector. */
public final class StudioHubScreen extends StudioScreen {
    private record Option(String title,String description,String route) { }
    private record Group(String title,List<Option> options) { }
    private record GroupView(String title,int x,int y,int width) { }
    private record Row(AbstractWidget widget,int y) { }
    private record WidgetOption(String id,String title,String description,String route) { }
    private static final List<WidgetOption> WIDGETS=List.of(
        new WidgetOption("armor","Armor","Equipment and durability","Equipment"),
        new WidgetOption("potions","Potion effects","Icons, names and timers","Effects"),
        new WidgetOption("direction","Compass","Direction and heading","Compass"),
        new WidgetOption("scoreboard","Scoreboard","Server information","Scoreboard"),
        new WidgetOption("coordinates","Coordinates","Position and dimension","Coordinates"),
        new WidgetOption("fps","Frame rate","Frames per second","module:fps"));
    private static final List<String> ANCHORS=List.of("TOP_LEFT","TOP_CENTER","TOP_RIGHT","MIDDLE_LEFT","MIDDLE_CENTER","MIDDLE_RIGHT","BOTTOM_LEFT","BOTTOM_CENTER","BOTTOM_RIGHT");
    private final Screen parent;
    private final String category;
    private final List<GroupView> groups=new ArrayList<>();
    private final List<Row> rows=new ArrayList<>();
    private final List<AbstractWidget> chrome=new ArrayList<>(),inspector=new ArrayList<>();
    private final SmoothValue scroll=new SmoothValue();
    private final StudioMotion.Tween inspectorEntrance=new StudioMotion.Tween(1);
    private StudioHubLayout layout;
    private String selected="direction",tab="Appearance";
    private long frameAt;
    private int maxScroll,contentEnd;
    private boolean barDragging;
    private int sectionIndex;
    private double inspectorShift,sectionShift;
    private final StudioMotion.Tween sectionEntrance=new StudioMotion.Tween(1);
    private String toast="";private long toastUntil;
    private String libraryQuery="";

    public StudioHubScreen(Screen parent,String category){
        super(Component.literal("Raichi / "+category));
        this.parent=entryParent(parent);
        this.category=StudioNavigation.categories().contains(category)?category:"HUD";
        var saved=StudioHubViewState.get(this.category);
        if(saved!=null){this.sectionIndex=Math.max(0,Math.min(options(this.category).size()-1,saved.section()));this.selected=saved.selected()==null?this.selected:saved.selected();this.tab=saved.tab()==null?this.tab:saved.tab();this.libraryQuery=saved.query();scroll.jump(saved.scroll());}
    }
    public String category(){return category;}
    public String selectedWidgetId(){return selected;}
    public String inspectorTab(){return tab;}
    public boolean showingAllHudSettings(){return false;}
    public int sectionIndex(){return sectionIndex;}
    public String sectionTitle(){return options(category).get(sectionIndex).title();}
    public static Screen entryParent(Screen parent){return parent instanceof StudioHubScreen hub?entryParent(hub.parent):parent;}
    private boolean dashboard(){return category.equals("HUD")&&sectionIndex>0;}
    private boolean arranging(){return category.equals("HUD")&&sectionIndex==0;}
    private <T extends AbstractWidget>T addChrome(T widget){chrome.add(widget);return addRenderableWidget(widget);}
    private <T extends AbstractWidget>T addInspector(T widget){inspector.add(widget);return addWidget(widget);}
    private <T extends AbstractWidget>T addRow(T widget){addWidget(widget);rows.add(new Row(widget,widget.getY()));return widget;}
    private RaichiButton button(String text,int x,int y,int w,int h,Runnable action){
        return RaichiButton.create(Component.literal(text),b->action.run()).bounds(x,y,w,h).build();
    }
    @Override protected void initStudio(){
        groups.clear();rows.clear();chrome.clear();inspector.clear();barDragging=false;
        layout=StudioHubLayout.of(width,height,options(category).get(sectionIndex).options().size());
        StudioNavigation.add(this,parent,width,category,this::addChrome);
        addChrome(button("Done",width-88,12,76,30,this::onClose));
        var vanilla=button(RaichiClient.CONFIG.vanillaLook?"Use Raichi UI":"Use vanilla UI",16,12,140,30,()->{
            RaichiClient.CONFIG.vanillaLook=!RaichiClient.CONFIG.vanillaLook;
            RaichiClient.CONFIG.save();toast=RaichiClient.CONFIG.vanillaLook?"Vanilla menus and HUD · client tools stay active":"Raichi menus and HUD restored";
            toastUntil=System.nanoTime()+3_000_000_000L;rebuild();
        });vanilla.setVariant(RaichiButton.Variant.NAV);vanilla.setSelected(RaichiClient.CONFIG.vanillaLook);
        vanilla.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Switch Minecraft menus and HUD in one click. Client tools, bindings and saved layouts stay available. Open the client again to switch back.")));addChrome(vanilla);
        if(!category.equals("HUD")&&!category.equals("All features")){
            var scope=resetScope();var defaults=button(SettingsResets.canUndo(scope)?"Undo reset":"Defaults",width-224,12,124,30,()->{
                flushSliders();var current=resetScope();
                if(SettingsResets.canUndo(current)){resetFeedback(SettingsResets.undo(current));return;}
                minecraft.setScreen(new net.minecraft.client.gui.screens.ConfirmScreen(accepted->{minecraft.setScreen(this);if(accepted)resetFeedback(SettingsResets.apply(resetScope()));},Component.literal("Restore this section?"),Component.literal("Reset settings in "+sectionTitle()+". Saved profiles, skins and player data are kept. You can undo this reset."),Component.literal("Restore defaults"),Component.literal("Cancel")));
            });defaults.setVariant(RaichiButton.Variant.NAV);defaults.setIcon("Reset");defaults.active=scope.available();defaults.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Restore settings in "+sectionTitle()+". Saved player data is kept; confirmation and Undo reset are available.")));addChrome(defaults);
        }
        headerSearch.setHint(Component.literal("Search features..."));
        if(category.equals("All features")){
            headerSearch.setValue(libraryQuery);
            headerSearch.setHint(Component.literal("Search every feature…"));
            headerSearch.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Filter every client module and settings page by name, description or category.")));
            headerSearch.setResponder(value->{libraryQuery=value;scroll.jump(0);rebuildCatalogRows();});
        }
        addSections();
        if(arranging())buildArrange();else if(dashboard())buildDashboard();else buildCatalog();
    }
    private void rebuild(){
        flushSliders();clearStudioWidgets();initStudio();
    }
    private SettingsResets.Scope resetScope(){return SettingsResets.section(category+":"+sectionIndex,options(category).get(sectionIndex).options().stream().map(Option::route).toList());}
    private void resetFeedback(String message){toast=message;toastUntil=System.nanoTime()+2_600_000_000L;rebuild();}
    private void addSections(){
        if(category.equals("All features"))return;
        var sections=options(category);int available=width-32,gap=8,total=gap*(sections.size()-1);
        int[] widths=new int[sections.size()];
        for(int i=0;i<widths.length;i++){widths[i]=StudioText.width(font,sections.get(i).title())+30;total+=widths[i];}
        int spare=Math.max(0,available-total),x=16;
        for(int i=0;i<sections.size();i++){
            final int index=i;int w=widths[i]+spare/sections.size();
            var button=button(sections.get(i).title(),x,118,w,40,()->selectSection(index));
            button.setVariant(RaichiButton.Variant.NAV);button.setSelected(i==sectionIndex);button.setSelectionMarker(false);addChrome(button);
            x+=w+gap;
        }
    }
    private void selectSection(int index){
        if(sectionIndex==index)return;
        sectionIndex=index;tab="Appearance";scroll.jump(0);sectionEntrance.jump(0);
        if(dashboard())selected=sectionWidgets().stream().filter(o->RaichiClient.HUD.widget(o.id())!=null).map(WidgetOption::id).findFirst().orElse(null);
        rebuild();
    }
    private static WidgetOption widgetOption(Option option){
        String route=option.route(),id=route.startsWith("module:")?route.substring(7):StudioNavigation.pageModule(route);
        if(route.equals("Coordinates"))id="coordinates";
        String widgetId=id==null?route:id;
        String description=WIDGETS.stream().filter(o->o.id().equals(widgetId)).map(WidgetOption::description).findFirst().orElse(option.description());
        return new WidgetOption(widgetId,option.title(),description,route);
    }
    private List<WidgetOption> sectionWidgets(){return options(category).get(sectionIndex).options().stream().map(StudioHubScreen::widgetOption).toList();}
    private void buildArrange(){
        int x=16,w=width-32,previewHeight=Math.max(240,Math.min(330,height-302));
        var edit=button("Edit layout",x+w-134,182,120,28,()->minecraft.setScreen(new HudEditorScreen(this,selected,"Layout")));
        edit.setIcon("Resize");addRow(edit);
        var fullscreen=button("Edit fullscreen",x+w-310,182,164,28,()->minecraft.setScreen(new StudioHudPreviewScreen(this,selected)));
        fullscreen.setIcon("Layout");addRow(fullscreen);
        int cardY=174+previewHeight+26,cardW=(w-24)/3;
        var list=options("HUD").getFirst().options();
        for(int i=0;i<list.size();i++){
            var option=list.get(i);
            addRow(new StudioFeatureCard(x+i*(cardW+12),cardY,cardW,84,option.title(),option.description(),option.route(),()->openOption(option),null,null,null));
        }
        contentEnd=cardY+92;maxScroll=0;scroll.jump(0);
    }
    private void buildDashboard(){
        int x=layout.left(),w=layout.centerWidth();
        var edit=button("Edit layout",x+w-150,layout.previewTop()+10,138,27,()->minecraft.setScreen(new HudEditorScreen(this,selected,"Layout")));
        edit.setIcon("Resize");addRow(edit);
        var list=sectionWidgets();
        for(int i=0;i<list.size();i++){
            var option=list.get(i);boolean widget=RaichiClient.HUD.widget(option.id())!=null;
            addRow(new StudioFeatureCard(layout.cardX(i),layout.cardY(i),layout.cardWidth(),layout.cardHeight(),
                option.title(),option.description(),option.id(),()->{if(widget)select(option.id());else openRoute(option.route());},
                ()->option.id().equals(selected),widget?()->RaichiClient.CONFIG.enabled(option.id()):null,widget?()->toggleWidget(option.id()):null));
        }
        buildInspector(false);
        contentEnd=layout.bottom()+8;maxScroll=Math.max(0,contentEnd-(height-10));scroll.clamp(0,maxScroll);
    }
    private void buildCatalog(){
        var list=catalogOptions();
        int gap=14,columns=Math.max(1,Math.min(3,(width-32+gap)/294)),top=236;
        int count=(list.size()+columns-1)/columns,cardHeight=108;
        int cardWidth=(width-32-gap*(columns-1))/columns;
        for(int i=0;i<list.size();i++){
            var option=list.get(i);
            String module=option.route().startsWith("module:")?option.route().substring(7):StudioNavigation.pageModule(option.route());
            int itemWidth=cardWidth;
            addRow(new StudioFeatureCard(16+i%columns*(cardWidth+gap),top+i/columns*(cardHeight+gap),itemWidth,cardHeight,
                option.title(),option.description(),option.route().startsWith("module:")?option.route().substring(7):option.route(),
                ()->openOption(option),null,module==null?null:()->RaichiClient.CONFIG.enabled(module),null).clipTo(170,height-10));
        }
        contentEnd=top+count*(cardHeight+gap)-gap;
        maxScroll=Math.max(0,contentEnd-(height-18));scroll.clamp(0,maxScroll);
    }
    private List<Option> catalogOptions(){
        var list=options(category).get(sectionIndex).options();
        if(!category.equals("All features"))return list;
        var entries=list.stream().map(option->new StudioFeatureIndex.Entry(option.title(),option.description(),option.route(),featureKeywords(option.route()))).toList();
        return StudioFeatureIndex.search(entries,libraryQuery).stream().map(entry->option(entry.title(),entry.description(),entry.route())).toList();
    }
    private static String featureKeywords(String route){
        if(route.startsWith("module:")){var module=RaichiClient.MODULES.get(route.substring(7));return module==null?"":module.category()+" "+StudioNavigation.categoryForModule(module.id());}
        return StudioNavigation.categoryForPage(route);
    }
    private void rebuildCatalogRows(){for(var row:rows)removeWidget(row.widget());rows.clear();groups.clear();buildCatalog();}
    private String sectionDescription(){return switch(category){
        case "All features"->"Every client setting in one searchable, alphabetical library.";
        case "Gameplay"->switch(sectionIndex){case 0->"Fine-tune movement, aim and camera comfort.";case 1->"Observe your practice and choose comfortable activity cameras.";default->"Useful tools for the way you play.";};
        case "Visuals"->switch(sectionIndex){case 0->"Tune atmosphere and the guides around your world.";case 1->"Refine item placement, animation and visual motion.";case 2->"Choose the feedback and model details you see during play.";default->"Style the regions and locations you mark in your world.";};
        default->switch(sectionIndex){case 0->"Set up the way your client looks and feels.";case 1->"Keep communication and feedback comfortable.";case 2->"Manage capture, integrations and your saved looks.";default->"Organize resources and explore installed features.";};
    };}
    private void renderCatalogHeading(GuiGraphics g,int offset){
        if(offset>60)return;
        g.enableScissor(10,170,width-12,height-10);
        try{
            StudioText.sectionHeading(g,font,sectionTitle(),16,183-offset);
            StudioText.draw(g,font,sectionDescription(),16,209-offset,StudioTheme.MUTED,false);
            String count=catalogOptions().size()+" features";
            StudioText.draw(g,font,count,width-16-StudioText.width(font,count),187-offset,StudioTheme.FAINT,false);
            if(category.equals("All features")&&rows.isEmpty())StudioText.draw(g,font,"No matching features. Try another name or category.",16,251-offset,StudioTheme.MUTED,false);
        }finally{g.disableScissor();}
    }
    private void openOption(Option option){openRoute(option.route());}
    private void openRoute(String route){
        if(route.startsWith("module:")){
            String id=route.substring(7);RaichiClient.CONFIG.touchModule(id);
            minecraft.setScreen(ModuleSettingsScreen.forModule(this,id));
        }else minecraft.setScreen(StudioNavigation.open(this,route));
    }
    private void toggleWidget(String id){
        RaichiClient.CONFIG.modules.put(id,!RaichiClient.CONFIG.enabled(id));RaichiClient.CONFIG.save();
    }
    private WidgetOption selectedOption(){return options("HUD").stream().flatMap(g->g.options().stream()).map(StudioHubScreen::widgetOption).filter(o->o.id().equals(selected)).findFirst().orElse(null);}
    private void select(String id){
        if(id.equals(selected))return;
        selected=id;tab="Appearance";buildInspector(true);
    }
    private void flushSliders(){for(var widget:inspector)if(widget instanceof StudioValueSlider slider)slider.flush();}
    private ClientConfig.HudPlacement placement(){return RaichiClient.CONFIG.placement(selected);}
    private void saveAppearance(){placement().appearanceOverride=true;RaichiClient.CONFIG.save();}
    private void inspectorTab(String next){if(tab.equals(next))return;tab=next;buildInspector(true);}
    private void buildInspector(boolean animate){
        flushSliders();for(var widget:inspector)removeWidget(widget);inspector.clear();
        if(animate)inspectorEntrance.jump(0);
        if(selected==null)return;
        int x=layout.inspectorX()+16,w=layout.inspectorWidth()-32,top=170;
        var close=button("×",layout.inspectorX()+layout.inspectorWidth()-34,top+12,24,25,()->{selected=null;buildInspector(false);});
        close.setVariant(RaichiButton.Variant.NAV);close.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Close inspector")));addInspector(close);
        var enabled=button("Enabled",x,top+84,w,36,()->toggleWidget(selected));enabled.setToggle(()->RaichiClient.CONFIG.enabled(selected));addInspector(enabled);
        int half=(w-4)/2;
        var appearance=button("Appearance",x+2,top+132,half,29,()->inspectorTab("Appearance"));appearance.setSelected(tab.equals("Appearance"));appearance.setVariant(RaichiButton.Variant.NAV);addInspector(appearance);
        var position=button("Layout",x+half+2,top+132,w-half-4,29,()->inspectorTab("Layout"));position.setSelected(tab.equals("Layout"));position.setVariant(RaichiButton.Variant.NAV);addInspector(position);
        var p=placement();
        if(tab.equals("Appearance")){
            var scale=new StudioValueSlider(x,top+192,w,"Scale",.35,2.5,.01,p.scale,v->{placement().scale=v;},v->Math.round(v*100)+"%");
            scale.bind(()->placement().scale);addInspector(scale);
            var background=new StudioValueSlider(x,top+258,w,"Background",0,1,.01,p.background?p.opacity:0,v->{var a=placement();a.opacity=v;a.background=v>0;a.appearanceOverride=true;},v->Math.round(v*100)+"%");
            background.bind(()->placement().background?placement().opacity:0);addInspector(background);
            var specific=button(specificLabel(),x,top+324,w,32,this::specificAction);
            if(!selected.equals("direction"))specific.setToggle(this::specificEnabled);
            addInspector(specific);
        }else{
            int gw=minecraft.getWindow().getGuiScaledWidth(),gh=minecraft.getWindow().getGuiScaledHeight();
            var horizontal=new StudioValueSlider(x,top+192,w,"Position X",-gw,gw,1,p.x,v->placement().x=(int)v,v->Math.round(v)+" px");
            horizontal.bind(()->placement().x);addInspector(horizontal);
            var vertical=new StudioValueSlider(x,top+258,w,"Position Y",-gh,gh,1,p.y,v->placement().y=(int)v,v->Math.round(v)+" px");
            vertical.bind(()->placement().y);addInspector(vertical);
            addInspector(button("Anchor · "+pretty(p.anchor),x,top+324,w,32,()->choose(x,top+358,w,ANCHORS,placement().anchor,StudioHubScreen::pretty,value->{placement().anchor=value;RaichiClient.CONFIG.save();buildInspector(false);})));
            
        }
        addInspector(button("Widget settings",x,top+370,w,30,()->{var option=selectedOption();if(option!=null)openRoute(option.route());}));
        var scope=SettingsResets.widget(selected,tab);
        var reset=button(SettingsResets.canUndo(scope)?"Undo reset":"Reset "+tab.toLowerCase(Locale.ROOT),x,top+408,w,29,()->{
            flushSliders();var current=SettingsResets.widget(selected,tab);
            toast=SettingsResets.canUndo(current)?SettingsResets.undo(current):SettingsResets.apply(current);
            toastUntil=System.nanoTime()+2_600_000_000L;buildInspector(false);
        });
        reset.setVariant(RaichiButton.Variant.NAV);reset.setIcon("Reset");addInspector(reset);
    }
    private String specificLabel(){var c=RaichiClient.CONFIG;return switch(selected){
        case "direction"->"Display · "+(c.directionDisplay.equals("STRIP")?"Compass strip":"Heading text");
        case "armor"->"Durability percentage";
        case "potions"->"Show effect icons";
        case "scoreboard"->"Show score numbers";
        case "coordinates"->"Dimension comparison";
        default->"Show background";};}
    private void specificAction(){
        var c=RaichiClient.CONFIG;
        switch(selected){
            case "direction"->c.directionDisplay=c.directionDisplay.equals("STRIP")?"TEXT":"STRIP";
            case "armor"->c.armorPercent=!c.armorPercent;
            case "potions"->c.potionIcons=!c.potionIcons;
            case "scoreboard"->c.scoreboardNumbers=!c.scoreboardNumbers;
            case "coordinates"->c.coordinatesComparison=!c.coordinatesComparison;
            default->{placement().background=!placement().background;placement().appearanceOverride=true;}
        }
        c.save();buildInspector(false);
    }
    private boolean specificEnabled(){var c=RaichiClient.CONFIG;return switch(selected){
        case "armor"->c.armorPercent;case "potions"->c.potionIcons;case "scoreboard"->c.scoreboardNumbers;
        case "coordinates"->c.coordinatesComparison;default->placement().background;};}
    private static String pretty(String value){String s=value.toLowerCase(java.util.Locale.ROOT).replace('_',' ');return Character.toUpperCase(s.charAt(0))+s.substring(1);}
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();double seconds=frameAt==0?0:(now-frameAt)/1e9;frameAt=now;
        boolean instant=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        scroll.advance(seconds,instant);int offset=(int)Math.round(scroll.value());
        StudioText.heading(g,font,category,16,57);
        StudioText.draw(g,font,category.equals("HUD")?"Make every detail yours.":StudioNavigation.categoryDescription(category),16,89,StudioTheme.MUTED,false);
        g.fill(16,110,width-16,111,StudioTheme.alpha(StudioTheme.STROKE,72));
        g.fill(16,166,width-16,167,StudioTheme.alpha(StudioTheme.STROKE,100));
        double entrance=sectionEntrance.sample(1,now,220_000_000L,instant);sectionShift=8*(1-entrance);
        var bodyGraphics=new StudioGraphics(g,g instanceof StudioGraphics parentGraphics?parentGraphics.opacity()*(float)entrance:(float)entrance);
        bodyGraphics.pose().pushMatrix();bodyGraphics.pose().translate(0,(float)sectionShift);
        try{
            if(arranging())renderArrange(bodyGraphics);else if(dashboard())renderDashboard(bodyGraphics,mx,my,dt,now,instant);else renderCatalogHeading(bodyGraphics,offset);
            int contentTop=170;
            bodyGraphics.enableScissor(10,contentTop,dashboard()?layout.inspectorX()-10:width-12,height-10);
            try{
                for(var row:rows){var widget=row.widget();widget.setY(row.y()-offset);widget.visible=category.equals("HUD")?widget.getY()>=contentTop&&widget.getBottom()<=height-10:widget.getBottom()>contentTop&&widget.getY()<height-10;
                    if(widget.visible)widget.render(bodyGraphics,mx,my,dt);}
            }finally{bodyGraphics.disableScissor();}
            if(maxScroll>0)StudioText.scrollbar(bodyGraphics,dashboard()?layout.inspectorX()-8:width-7,contentTop,height-14,offset,maxScroll);
        }finally{bodyGraphics.pose().popMatrix();}
        for(var widget:chrome)if(widget.getX()>=0&&!isPresentationChrome(widget))widget.render(g,mx,my,dt);
        if(System.nanoTime()<toastUntil){int tw=StudioText.width(font,toast)+28;StudioGraphics.glassPanel(g,(width-tw)/2,height-39,tw,27,8,StudioTheme.SELECTED,true);StudioText.center(g,font,toast,width/2,height-32,StudioTheme.TEXT);}
    }
    private void renderArrange(GuiGraphics g){
        int x=16,y=174,w=width-32,h=Math.max(240,Math.min(330,height-302));
        StudioGraphics.glassPanel(g,x,y,w,h,11,StudioTheme.PANEL,true);
        StudioText.shape(g,"circle",x+16,y+18,8,8,minecraft.player==null?StudioTheme.FAINT:0xFF69D79D);
        StudioText.draw(g,font,"HUD canvas preview",x+34,y+15,StudioTheme.TEXT,true);
        int sx=x+2,sy=y+43,sw=w-4,sh=h-45;
        g.enableScissor(sx,sy,sx+sw,sy+sh);
        try{StudioBackdrop.drawCover(g,sx,sy,sw,sh,1);RaichiClient.HUD.beginEditorFrame();RaichiClient.HUD.renderDashboardPreview(g,null,sx+12,sy+8,sw-24,sh-34);}
        finally{g.disableScissor();}
        g.fillGradient(sx,sy+sh-38,sx+sw,sy+sh,0x000B0E14,0xA60B0E14);
        String state=minecraft.player==null?"Sample data · enter a world for your live HUD":RaichiClient.HUD.dashboardPreviewUsesSample(null)?"Live HUD with sample placeholders · world snapshot":"Your enabled HUD · world snapshot";
        StudioText.draw(g,font,state,x+14,y+h-24,StudioTheme.MUTED,false);
    }
    private void renderDashboard(GuiGraphics g,int mx,int my,float dt,long now,boolean instant){
        int x=layout.left(),y=layout.previewTop(),w=layout.centerWidth(),h=layout.previewHeight();
        StudioGraphics.glassPanel(g,x,y,w,h,11,StudioTheme.PANEL,true);
        StudioText.shape(g,"circle",x+16,y+18,8,8,minecraft.player==null?StudioTheme.FAINT:0xFF69D79D);
        StudioText.draw(g,font,"Live preview",x+34,y+15,StudioTheme.TEXT,true);
        int sx=x+2,sy=y+43,sw=w-4,sh=h-45;
        g.enableScissor(sx,sy,sx+sw,sy+sh);
        try{
            StudioBackdrop.drawCover(g,sx,sy,sw,sh,1);
            RaichiClient.HUD.beginEditorFrame();
            if(tab.equals("Appearance"))RaichiClient.HUD.renderFocusedDashboardPreview(g,selected,sx+8,sy+8,sw-16,sh-34);
            else RaichiClient.HUD.renderDashboardPreview(g,selected,sx+8,sy+8,sw-16,sh-34);
        }finally{g.disableScissor();}
        StudioText.roundedOutline(g,x,y+42,w,h-42,9,StudioTheme.alpha(StudioTheme.STROKE,160));
        boolean sample=selected!=null&&(tab.equals("Appearance")?RaichiClient.HUD.previewUsesSample(selected):RaichiClient.HUD.dashboardPreviewUsesSample(selected));
        String state=selected==null?"Select a widget":sample?"Sample data":"Live HUD · world snapshot";
        g.fillGradient(sx,sy+sh-35,sx+sw,sy+sh,0x000B0E14,0xA60B0E14);
        StudioText.draw(g,font,StudioText.fit(font,state,w-24,false),x+12,y+h-23,StudioTheme.MUTED,false);
        StudioText.sectionHeading(g,font,"Widgets",x,layout.cardsTop()-30);
        int ix=layout.inspectorX(),iw=layout.inspectorWidth();
        StudioGraphics.glassPanel(g,ix,170,iw,height-184,11,StudioTheme.alpha(StudioTheme.PANEL,215),true);
        if(selected==null){
            StudioIcons.draw(g,"Properties",ix+iw/2-18,292,36,StudioTheme.ACCENT);
            StudioText.center(g,font,"Select a widget",ix+iw/2,353,StudioTheme.TEXT);
            StudioText.paragraph(g,font,"Choose a card to adjust its appearance and placement.",ix+20,387,iw-40,3,19,StudioTheme.MUTED);
            inspectorShift=0;return;
        }
        double entrance=inspectorEntrance.sample(1,now,220_000_000L,instant);inspectorShift=8*(1-entrance);
        var animated=new StudioGraphics(g,g instanceof StudioGraphics parentGraphics?parentGraphics.opacity()*(float)entrance:(float)entrance);
        animated.pose().pushMatrix();
        try{
            animated.pose().translate(0,(float)inspectorShift);
            var option=selectedOption();
            StudioText.heading(animated,font,option.title(),ix+16,188);
            StudioText.paragraph(animated,font,option.description(),ix+16,226,iw-32,1,18,StudioTheme.MUTED);
            StudioText.rounded(animated,ix+16,300,iw-32,34,8,StudioTheme.FIELD);
            animated.fill(ix+16,344,ix+iw-16,345,StudioTheme.alpha(StudioTheme.STROKE,130));
            for(var widget:inspector){widget.render(animated,mx,my,dt);if(widget instanceof StudioValueSlider slider)slider.flushIfIdle();}
            if(!RaichiClient.POLICY.allowed(selected))StudioText.paragraph(animated,font,"Unavailable under this server's client policy.",ix+16,height-62,iw-32,2,16,StudioTheme.MUTED);
        }finally{animated.pose().popMatrix();}
    }
    @Override protected double pointerYOffset(double x,double y){return x>=0&&y>=170?sectionShift+(dashboard()&&x>=layout.inspectorX()?inspectorShift:0):0;}
    public boolean scrollbarHit(double x,double y){int bx=dashboard()?layout.inspectorX()-13:width-16;return maxScroll>0&&x>=bx&&x<bx+16&&y>=170&&y<height-14;}
    public boolean scrollbarDragging(){return barDragging;}
    private void dragBar(double y){var metrics=ScrollbarMetrics.of(170,height-14,(int)Math.round(scroll.value()),maxScroll,height-184,contentEnd-170);scroll.jump(metrics.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){
        if(x>=0&&(!dashboard()||x<layout.inspectorX())&&y>=170&&y<height-14){scroll.target(scroll.target()-v*45);scroll.clamp(0,maxScroll);return true;}
        return super.studioMouseScrolled(x,y,h,v);
    }
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){
        if(e.button()==0&&scrollbarHit(e.x(),e.y())){barDragging=true;dragBar(e.y());return true;}
        if(e.button()==0&&(arranging()||dashboard()&&tab.equals("Layout"))){
            int px=arranging()?16:layout.left(),py=arranging()?174:layout.previewTop(),pw=arranging()?width-32:layout.centerWidth();
            int ph=arranging()?Math.max(240,Math.min(330,height-302)):layout.previewHeight();
            int inset=arranging()?12:8;
            String hit=RaichiClient.HUD.dashboardWidgetAt(arranging()?null:selected,px+2+inset,py+43+8,pw-4-inset*2,ph-45-34,e.x(),e.y());
            if(hit!=null){
                var sections=options("HUD");
                for(int i=1;i<sections.size();i++)for(var option:sections.get(i).options())if(widgetOption(option).id().equals(hit)){
                    if(sectionIndex!=i)selectSection(i);selected=hit;tab="Appearance";buildInspector(true);return true;
                }
            }
        }
        return super.studioMouseClicked(e,twice);
    }
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override protected void closeStudio(){flushSliders();minecraft.setScreen(parent);}
    @Override public void removed(){flushSliders();StudioHubViewState.save(category,new StudioHubViewState.State(sectionIndex,selected,tab,libraryQuery,scroll.target()));super.removed();}
    @Override public boolean keyPressed(net.minecraft.client.input.KeyEvent event){
        if(category.equals("All features")&&headerSearch.isFocused()&&(event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_ENTER||event.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_KP_ENTER)){
            var matches=catalogOptions();if(matches.size()==1)openOption(matches.getFirst());return true;
        }
        return super.keyPressed(event);
    }

    private static Option option(String title,String description,String route){return new Option(title,description,route);}
    private static Group group(String title,Option... options){return new Group(title,List.of(options));}
    private static List<Group> options(String category){return switch(category){
        case "HUD"->List.of(
            group("Arrange your screen",
                option("Edit HUD layout","Move and resize elements on the canvas","Layout"),
                option("Choose widgets","Find the elements you want to see","Widgets"),
                option("Widget appearance","Refine the selected element's style","Properties")),
            group("Equipment and location",
                option("Armor","Vanilla equipment icons and durability","Equipment"),
                option("Potion effects","Vanilla effect icons, names and timers","Effects"),
                option("Compass","Direction and heading display","Compass"),
                option("Coordinates","Position, axes and dimension comparison","Coordinates")),
            group("Server elements",
                option("Scoreboard","Server scoreboard presentation","Scoreboard"),
                option("Player list","Player heads, latency and list style","PlayerList"),
                option("Boss bars","Boss-bar placement and appearance","BossBars"),
                option("Titles","Title placement, size and type","Titles"),
                option("Audio subtitles","Position and style for native subtitles","AudioSubtitles")),
            group("Status and detail",
                option("Frame rate","Independent FPS display and style","module:fps"),
                option("Performance","Frame pacing and HUD update preferences","module:performance"),
                option("Hotbar keys","Labels for your current hotbar bindings","HotbarKeys"),
                option("Item history","Recent pickups and predicted drops","ItemHistory"),
                option("Nameplates","Name visibility, color and size","Nametags"))
        );
        case "Gameplay"->List.of(
            group("Movement and controls",
                option("Movement","Movement state and speed preferences","Movement"),
                option("Input display","Keystrokes and click counters","Input"),
                option("Crosshair","Shape, size, color and visibility","Crosshair"),
                option("Camera","Freelook, FOV and camera comfort","Camera"),
                option("Zoom","Zoom strength and smooth transitions","module:zoom"),
                option("Sprint","Toggle-sprint behavior","module:sprint")),
            group("Practice and feedback",
                option("Attack feedback","Attributed observed damage and native kill sound","AttackFeedback"),
                option("Movement training","Observed hit timing, session stats and ground trace","Training"),
                option("Automatic perspective","Temporary camera choices for your activities","AutoPerspective")),
            group("Tools for play",
                option("Nearby team","Observed teammates, distances and direction","module:team_view"),
                option("Timers","Manage your own timers and stopwatch","Timers"),
                option("Inventory","Search, slot locks and item protection","Inventory"),
                option("World tools","Minimap, target details and light display","Tools"),
                option("Connection & recovery","Reconnect controls and your death locations","Connection"),
                option("Waypoints","Save and organize your locations","Waypoints"),
                option("TNT countdown","Fuse labels and warning preferences","TntCountdown"),
                option("Long tooltips","Scrolling controls for extended tooltips","Tooltips"))
        );
        case "Visuals"->List.of(
            group("World appearance",
                option("Scene composition","World color and previous-frame motion effect","Scene"),
                option("World","Sky, fog, weather and visual time","World"),
                option("Particles","Individual particle size, color and amount","Particles"),
                option("Block outline","Outline and selected-face appearance","BlockOutline"),
                option("Chunk borders","Chunk grid, section bands and line style","ChunkBorders")),
            group("Items and motion",
                option("Item and hotbar presentation","Flat drops, potion shine, enchantment labels and native hotbar","ItemPresentation"),
                option("Elytra tools","Native wear estimate, wing presentation and explicit swap","Elytra"),
                option("Visible loot","Observed item age, names and depth-tested markers","VisibleItems"),
                option("Dropped items","Item scale and local visual motion","DroppedItems"),
                option("First-person animations","Swing style and item swaps","Animations"),
                option("Held items","First-person item placement and size","HeldItems"),
                option("Shields","Shield visibility, position and size","Shields"),
                option("Enchantment glint","Glint strength and speed","Glint")),
            group("Effects and models",
                option("Extruded skin layers","Selected outer skin pixels in three dimensions","SkinLayers"),
                option("Hurt model tint","Choose base-model damage feedback colors","HurtColor"),
                option("Low-health tint","Screen-edge feedback and intensity","DamageTint"),
                option("Totem animation","Native model placement and motion","Totems"),
                option("Creature models","Visual model-size preferences","MobSize"),
                option("Entity hitboxes","Category visibility and outline style","Hitboxes")),
            group("Selection displays",
                option("WorldEdit selection","Local selection outlines and fill","Selections"),
                option("World markers","Saved-location marker appearance","Markers"))
        );
        case "All features"->allFeatures();
        default->List.of(
            group("Make it yours",
                option("All client features","Search every module and settings page","All features"),
                option("Client appearance","Shared text, cards, effects and motion","Appearance"),
                option("Profiles","Save and load your layouts","Profiles"),
                option("Server profiles","Choose layouts for each server or world","ServerProfiles"),
                option("Key bindings","Assign controls for client features","Bindings"),
                option("Menus","Menu style and accessibility options","Menus")),
            group("Communication and comfort",
                option("Native music","Installed tracks and user-selected local OGG audio","NativeMusic"),
                option("HUD auto-hide","Calm native bars with immediate activity wake","IdleHud"),
                option("Chat","Timestamps, templates and local history","Chat"),
                option("Name privacy","Your local alias and name visibility","Privacy"),
                option("Sounds","Individual sound-event controls","Sounds"),
                option("Cursor","Menu pointer appearance and size","Cursors")),
            group("Create and personalize",
                option("Recording","Recording controls and integration status","Recording"),
                option("Voice","Available voice integration controls","Voice"),
                option("Cosmetics","Your cosmetic locker and saved looks","Cosmetics")),
            group("Resources and advanced options",
                option("Log care","Review, retain and recover archived logs","LogCare"),
                option("Notifications","Native toast types, position and sound","Notifications"),
                option("Compact debug","Choose fields in your F3 panel","Debug"),
                option("Resource packs","Favorites, sorting and pack profiles","Packs"),
                option("Installed mods","Compatibility and installed-mod settings","Compatibility"),
                option("Module browser","Browse and toggle installed modules","Modules"))
        );
    };}
    private static List<Group> allFeatures(){
        var unique=new java.util.TreeMap<String,Option>(String.CASE_INSENSITIVE_ORDER);
        for(String source:List.of("HUD","Gameplay","Visuals","Client"))
            for(var group:options(source))for(var option:group.options()){
                if(option.route().equals("All features"))continue;
                String module=StudioNavigation.pageModule(option.route());
                String route=module==null?option.route():"module:"+module;
                unique.putIfAbsent(route,option(option.title(),option.description(),route));
            }
        for(var module:RaichiClient.MODULES.all())unique.putIfAbsent("module:"+module.id(),option(module.name(),module.description(),"module:"+module.id()));
        // Pages with several modules and management-only settings stay directly accessible.
        for(String source:List.of("HUD","Gameplay","Visuals","Client"))for(String page:StudioNavigation.categoryPages(source)){
            String module=StudioNavigation.pageModule(page);
            if(module==null)unique.putIfAbsent(page,option(StudioNavigation.label(page),"Configure "+StudioNavigation.label(page).toLowerCase(Locale.ROOT),page));
        }
        var list=new ArrayList<>(unique.values());
        list.sort(java.util.Comparator.comparing(Option::title,String.CASE_INSENSITIVE_ORDER).thenComparing(Option::route));
        return List.of(new Group("Browse alphabetically",List.copyOf(list)));
    }
}

