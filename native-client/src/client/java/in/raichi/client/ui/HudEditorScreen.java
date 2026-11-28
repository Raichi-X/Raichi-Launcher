package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.hud.HudManager.Widget;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;
import in.raichi.client.ui.StudioInspectorModel.Row;
import java.util.*;

/** Independent HUD composition with a large canvas and clearly spaced, tabbed properties. */
public final class HudEditorScreen extends StudioScreen {
    private static final int LIB_X=8, LIST_TOP=136, LIST_ROW=25;
    private static final String[] ANCHORS={"TOP_LEFT","TOP_CENTER","TOP_RIGHT","MIDDLE_LEFT","MIDDLE_CENTER","MIDDLE_RIGHT","BOTTOM_LEFT","BOTTOM_CENTER","BOTTOM_RIGHT"};
    private static final int[] SWATCHES={StudioTheme.TEXT,StudioTheme.ACCENT,0xFF79DCC5,0xFF8FC6EF,0xFFE9C78F,0xFFE89DAE,0xFFB9C4D3};
    private record Snapshot(Map<String,Boolean> modules,Map<String,ClientConfig.HudPlacement> hud,
        String primaryDimension,String comparisonDimension,boolean comparison,double falling,boolean reducedMotion,ClientConfig.HudPlacement globalAppearance,double globalScale,String profile,boolean accentBar,boolean smartPanel) { }
    private final Screen parent;
    private final String page;
    private static final ArrayDeque<Snapshot> undo=new ArrayDeque<>(),redo=new ArrayDeque<>();
    private static long historyVisit=-1;
    private final SmoothValue libraryEase=new SmoothValue(),inspectorEase=new SmoothValue(),tabEase=new SmoothValue();
    private final Map<String,SmoothValue> switches=new HashMap<>();
    private String selected,dragging,resizing,activeSlider,scrollingPane,widgetQuery="",tab="General";
    private final Set<String> collapsedInspector=new HashSet<>();
    private double resizeStartX,resizeStartY,resizeStartScale,frameSeconds;
    private int resizeStartWidth,resizeStartHeight,offX,offY,LIB_W,panelX,inspectorScroll,guideX=-1,guideY=-1;
    private int resizeHandle=7,resizeStartLeft,resizeStartTop;
    private EditBox positionXBox,positionYBox;
    private EditBox textColorBox,backgroundColorBox,labelColorBox,borderColorBox,shadowColorBox;
    private StudioEditBox widgetSearch;
    private static ClientConfig.HudPlacement appearanceClipboard;
    private String toast="";private long toastUntil;
    private int contextX,contextY,contextSelected;private long contextAt;private boolean contextOpen;
    private String tooltipRow="";private long tooltipAt;
    private static final String[] CONTEXT={"Lock position","Hide widget","Copy appearance","Paste appearance","Reset widget","Properties"};
    private final SmoothValue selectionEase=new SmoothValue(),guideEase=new SmoothValue();
    private int lastGuideX=-1,lastGuideY=-1;
    private HudPreviewTransform preview;
    private int gameWidth,gameHeight;
    private List<Widget> filtered=List.of();
    private record LibraryEntry(String category,Widget widget) { }
    private List<LibraryEntry> entries=List.of();
    private final Set<String> collapsed=new HashSet<>();
    private static final List<String> GROUPS=List.of("Performance","Location","Movement","Input","Equipment","Services");
    private List<Row> rows=List.of();
    private final List<StudioFocusControl> rowFocus=new ArrayList<>();
    private boolean enabledOnly,syncingColorFields,pendingSave;
    private long editedAt,frameAt;
    public HudEditorScreen(Screen parent) { this(parent,null,"Layout"); }
    public HudEditorScreen(Screen parent,String focus) { this(parent,focus,"Layout"); }
    public HudEditorScreen(Screen parent,String focus,String page) { super(Component.literal("Raichi HUD Studio"));this.parent=parent;selected=focus;this.page=page.equals("Appearance")?"Properties":page; }
    private boolean propertiesPage(){return page.equals("Properties");}
    private int contentTop(){return 214;}
    private int contentBottom(){return height-36;}
    private int canvasRight(){return panelX-18;}
    private int tabSlide(){return (int)Math.round((1.0-tabEase.value())*8.0);}
    @Override protected double pointerYOffset(double localX,double localY){return propertiesPage()&&localX>=panelX&&localY>=contentTop()&&localY<contentBottom()?tabSlide():0;}
    @Override protected void initStudio() {
        gameWidth=minecraft.getWindow().getGuiScaledWidth();gameHeight=minecraft.getWindow().getGuiScaledHeight();
        if(historyVisit!=StudioSession.visit()){undo.clear();redo.clear();historyVisit=StudioSession.visit();}
        int inspectorWidth=propertiesPage()?360:300;
        // Keep the composition canvas spacious. The widget catalog is a dedicated
        // Studio page, so it must not consume a permanent third column here.
        LIB_W=0;
        panelX=width-inspectorWidth-12;
        StudioNavigation.add(this,parent,width,page,this::addRenderableWidget);
        if(LIB_W>0) {
            widgetSearch=new StudioEditBox(font,LIB_X+5,102,LIB_W-10,25,Component.literal("Search widgets"));
            widgetSearch.setLeadingIcon("Search");widgetSearch.setHint(Component.literal("Find a widget…"));
            widgetSearch.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Filter the widget library by name or category.")));
            widgetSearch.setTooltipDelay(java.time.Duration.ofMillis(350));widgetSearch.setValue(widgetQuery);
            widgetSearch.setResponder(value->{widgetQuery=value;libraryEase.jump(0);refreshLibrary();});
            addRenderableWidget(widgetSearch);
        }
        if(selected==null)selected=StudioSession.selectedWidget();
        if(selected==null||RaichiClient.HUD.widget(selected)==null)selected=firstEnabledWidget();
        StudioSession.select(selected);
        RaichiClient.HUD.freezeEditor(false);
        int previewX=12;
        preview=HudPreviewTransform.fit(gameWidth,gameHeight,previewX,198,canvasRight(),height-34);
        String[] labels=propertiesPage()?new String[]{"Widgets","Layout","Expand"}:new String[]{"Widgets","Undo","Redo","Grid","Snap","Expand"};
        int gap=10,bw=(canvasRight()-previewX-gap*(labels.length-1))/labels.length;
        for(int i=0;i<labels.length;i++) {
            final String action=labels[i];
            var tool=RaichiButton.create(Component.literal(labels[i]),b->{
                switch(action) {
                    case "Widgets"->minecraft.setScreen(new StudioWidgetsScreen(parent));
                    case "Expand"->minecraft.setScreen(new StudioHudPreviewScreen(this,selected));
                    case "Properties"->minecraft.setScreen(new HudEditorScreen(parent,selected,"Properties"));
                    case "Layout"->minecraft.setScreen(new HudEditorScreen(parent,selected,"Layout"));
                    case "Layouts"->minecraft.setScreen(new StudioProfilesScreen(this));
                    case "Save"->{save();flushSave();notifySaved(RaichiClient.CONFIG.saveFailed()?"Could not save · use Retry save":"Layout saved");}
                    case "Undo"->undo();case "Redo"->redo();
                    case "Grid"->{RaichiClient.CONFIG.hudGridEnabled=!RaichiClient.CONFIG.hudGridEnabled;save();}
                    case "Snap"->{RaichiClient.CONFIG.hudSnapEnabled=!RaichiClient.CONFIG.hudSnapEnabled;save();}
                    case "Reset"->{beforeChange();RaichiClient.LAYOUTS.apply(RaichiClient.CONFIG,"Minimal");select(firstEnabledWidget());save();notifySaved("Layout reset · Undo available");}
                }
            }).bounds(previewX+i*(bw+gap),126,bw,32).build();
            tool.setIcon(action.equals("Expand")?"Resize":action);
            if(action.equals("Expand"))tool.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Open a full-screen HUD canvas. Drag widgets and their resize handles directly.")));
            addRenderableWidget(tool);
        }
        {
            var reset=RaichiButton.create(Component.literal("Reset"),b->{beforeChange();RaichiClient.LAYOUTS.apply(RaichiClient.CONFIG,"Minimal");select(firstEnabledWidget());save();notifySaved("Layout reset · Undo available");}).bounds(canvasRight()-186,68,88,30).build();reset.setIcon("Reset");
            reset.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Reset layout. Ctrl+Z restores the previous layout.")));addRenderableWidget(reset);
            var save=RaichiButton.create(Component.literal("Save"),b->{save();flushSave();notifySaved(RaichiClient.CONFIG.saveFailed()?"Could not save · use Retry save":"Layout saved");}).bounds(canvasRight()-88,68,88,30).variant(RaichiButton.Variant.PRIMARY).build();save.setIcon("Save");
            save.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Save every widget's independent position and appearance")));addRenderableWidget(save);
        }
        if(!propertiesPage()){
            var edit=RaichiButton.create(Component.literal("Properties"),b->minecraft.setScreen(new HudEditorScreen(parent,selected,"Properties"))).bounds(inspectorX(),164,inspectorRight()-inspectorX(),30).build();
            edit.setIcon("Appearance");edit.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Open the dedicated Properties page")));addRenderableWidget(edit);
        }
        int doneW=72,cursorW=78,modulesW=96,headerGap=6,headerRight=width-12;
        var modules=RaichiButton.create(Component.literal("Modules"),b->minecraft.setScreen(new StudioModulesScreen(parent))).bounds(headerRight-doneW-headerGap-cursorW-headerGap-modulesW,12,modulesW,30).build();
        modules.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Browse and enable HUD modules.")));addRenderableWidget(modules);
        var cursor=RaichiButton.create(Component.literal("Cursor"),b->minecraft.setScreen(new StudioSectionScreen(parent,"Cursors"))).bounds(headerRight-doneW-headerGap-cursorW,12,cursorW,30).build();
        cursor.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Choose a cursor and crosshair.")));addRenderableWidget(cursor);
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(headerRight-doneW,12,doneW,30).build());
        {
        if(propertiesPage()) {
        String[] tabs={"General","Layout","Text","Card","Data"};
        int[] tabWidths=StudioInspectorModel.tabWidths(inspectorRight()-inspectorX()-4*(tabs.length-1),Arrays.stream(tabs).mapToInt(s->font.width(StudioText.component(s,true))).toArray());
        int tabX=inspectorX();
        for(int i=0;i<tabs.length;i++) {
            String name=tabs[i];
            RaichiButton button=RaichiButton.create(Component.literal(name),b->{tab=name;rebuildRows();inspectorEase.jump(0);tabEase.jump(0);tabEase.target(1);}).bounds(tabX,164,tabWidths[i],30).variant(RaichiButton.Variant.NAV).build();
            tabX+=tabWidths[i]+4;
            addRenderableWidget(button);
        }
        }
        int fieldX=inspectorX()+3,fieldW=inspectorRight()-fieldX-3;
        textColorBox=colorField(fieldX,fieldW,"Value color",0);
        labelColorBox=colorField(fieldX,fieldW,"Label color",1);
        backgroundColorBox=colorField(fieldX,fieldW,"Card color",2);
        borderColorBox=colorField(fieldX,fieldW,"Border color",3);
        shadowColorBox=colorField(fieldX,fieldW,"Shadow color",4);
        positionXBox=positionField(fieldX,fieldW,true);positionYBox=positionField(fieldX,fieldW,false);
        }
        refreshLibrary();rebuildRows();updateColorFields();tabEase.jump(1);selectionEase.jump(1);
    }
    private EditBox colorField(int x,int w,String label,int kind) {
        EditBox box=new StudioEditBox(font,x,contentTop(),w,28,Component.literal(label));box.setMaxLength(9);((StudioEditBox)box).setColorField();
        box.setResponder(value->{
            if(syncingColorFields||selectedPlacement()==null)return;
            Integer color=parseColor(value);if(color==null)return;
            var p=selectedPlacement();int current=switch(kind){case 0->p.textArgb;case 1->p.labelArgb;case 2->p.backgroundArgb;case 3->p.borderArgb;default->p.shadowArgb;};
            if(current==color)return;
            beforeChange();
            p.appearanceOverride=true;
            switch(kind){case 0->p.textArgb=color;case 1->p.labelArgb=color;case 2->p.backgroundArgb=color;case 3->p.borderArgb=color;default->p.shadowArgb=color;}
            save();
        });addRenderableWidget(box);return box;
    }
    private EditBox positionField(int x,int width,boolean horizontal){
        var box=new StudioEditBox(font,x,contentTop(),width,28,Component.literal(horizontal?"Horizontal position in game pixels":"Vertical position in game pixels"));
        box.setMaxLength(7);box.setFilter(value->value.matches("-?[0-9]{0,6}"));
        box.setResponder(value->{
            if(syncingColorFields||selectedWidget()==null||selectedPlacement().locked)return;
            try{
                int requested=Integer.parseInt(value);var bounds=RaichiClient.HUD.placementBounds(selectedWidget(),gameWidth,gameHeight);
                int next=in.raichi.client.hud.HudGeometry.clampPosition(requested,horizontal?gameWidth:gameHeight,horizontal?bounds.width():bounds.height());
                if(next==(horizontal?bounds.x():bounds.y()))return;
                beforeChange();RaichiClient.HUD.setAbsolutePosition(selectedWidget(),horizontal?next:bounds.x(),horizontal?bounds.y():next,gameWidth,gameHeight);save();
            }catch(NumberFormatException ignored){ }
        });addRenderableWidget(box);return box;
    }
    private void updatePositionFields(){
        var widget=selectedWidget();if(widget==null)return;var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth,gameHeight);
        syncingColorFields=true;
        if(positionXBox!=null&&!positionXBox.isFocused())positionXBox.setValue(Integer.toString(bounds.x()));
        if(positionYBox!=null&&!positionYBox.isFocused())positionYBox.setValue(Integer.toString(bounds.y()));
        syncingColorFields=false;
    }
    private String firstEnabledWidget() { for(var w:RaichiClient.HUD.widgets())if(RaichiClient.CONFIG.enabled(w.id()))return w.id();return "fps"; }
    private Widget selectedWidget() { return selected==null?null:RaichiClient.HUD.widget(selected); }
    private ClientConfig.HudPlacement selectedPlacement() { return selected==null?null:RaichiClient.CONFIG.placement(selected); }
    private void refreshLibrary() {
        String q=widgetQuery.trim().toLowerCase(Locale.ROOT);
        filtered=RaichiClient.HUD.widgets().stream()
            .filter(w->(!enabledOnly||RaichiClient.CONFIG.enabled(w.id()))&&(q.isEmpty()||w.label().toLowerCase(Locale.ROOT).contains(q)||w.id().contains(q)||group(w).toLowerCase(Locale.ROOT).contains(q))).toList();
        List<LibraryEntry> next=new ArrayList<>();
        for(String category:GROUPS) {
            var members=filtered.stream().filter(w->group(w).equals(category)).toList();if(members.isEmpty())continue;
            next.add(new LibraryEntry(category,null));
            if(!collapsed.contains(category)||!q.isEmpty())for(var w:members)next.add(new LibraryEntry(category,w));
        }entries=List.copyOf(next);
        clampScroll();
    }
    private static String group(Widget w){return in.raichi.client.hud.WidgetPresentation.category(w.id());}
    private void select(String id) { if(!Objects.equals(id,selected)){selectionEase.jump(0);selectionEase.target(1);}selected=id;StudioSession.select(id);RaichiClient.CONFIG.touchModule(id);updateColorFields();rebuildRows();inspectorEase.jump(0); }
    private void rebuildRows() { rebuildRows(true); }
    private void rebuildRows(boolean resetScroll) {
        rows=switch(tab) {
            case "General"->StudioInspectorModel.overview(collapsedInspector);
            case "Layout"->List.of(new Row("enabled","Visible","toggle"),new Row("scale","Size","slider"),new Row("anchor","Anchor","value"),new Row("positionX","Horizontal position","field"),new Row("positionY","Vertical position","field"),new Row("center","Center on screen","button"),new Row("hidden","Hide in game","toggle"),new Row("locked","Lock position","toggle"),new Row("reset","Reset widget","button"));
            case "Card"->List.of(new Row("background","Show card","toggle"),new Row("backgroundColor","Card color","field"),new Row("opacity","Background opacity","slider"),new Row("blur","Background blur","slider"),new Row("padding","Padding","value"),new Row("radius","Corner radius","value"),new Row("outline","Border","toggle"),new Row("borderColor","Border color","field"),new Row("borderOpacity","Border opacity","slider"),new Row("depth","Shadow","toggle"),new Row("shadowColor","Shadow color","field"),new Row("shadowOpacity","Shadow opacity","slider"),new Row("shadowRadius","Shadow softness","value"),new Row("shadowOffset","Shadow offset","value"),new Row("preset","Card style","value"));
            case "Data"->{
                if("coordinates".equals(selected))yield List.of(new Row("dimension","Coordinates in","value"),new Row("numberFormat","Number format","value"),new Row("comparison","Show comparison","toggle"),new Row("compareDimension","Compare with","value"),new Row("coordinateDetails","Coordinate settings","button"));
                if("walking".equals(selected))yield List.of(new Row("falling","Falling after","value"),new Row("movementInfo","Jump / crouch / sprint","info"));
                yield List.of(new Row("details","Widget settings","button"),new Row("keybinds","Minecraft controls","button"),new Row("lineSpacing","Line spacing","value"),new Row("motion","Smooth animations","toggle"),new Row("performance","Performance center","button"));
            }
            default->List.of(new Row("theme","Use global appearance","toggle"),new Row("font","Font","value"),new Row("weight","Value weight","value"),new Row("textSize","Text size","slider"),new Row("valueColor","Value color","field"),new Row("valueColorMode","Value color behavior","value"),new Row("alignment","Text alignment","value"),new Row("separateLabel","Separate label","toggle"),new Row("labelWeight","Label weight","value"),new Row("labelColor","Label color","field"),new Row("textOpacity","Text opacity","slider"),new Row("icons","Show icon","toggle"),new Row("shadow","Text shadow","toggle"),new Row("palette","Coordinated colors","button"),new Row("copyAppearance","Copy appearance","button"),new Row("pasteAppearance","Paste appearance","button"));
        };
        if(tab.equals("Data")||tab.equals("Layout")){var expanded=new ArrayList<>(rows);expanded.add(0,new Row("visibility","Show when","value"));rows=List.copyOf(expanded);}
        if(tab.equals("Text")){var expanded=new ArrayList<>(rows);expanded.add(8,new Row("labelVisible","Show label","toggle"));expanded.add(9,new Row("labelStyle","Label placement","value"));rows=List.copyOf(expanded);}
        if(resetScroll)inspectorEase.jump(0);
        clampScroll();
        rebuildRowFocus();
    }
    private void rebuildRowFocus(){
        String retained=getFocused() instanceof StudioFocusControl control?control.id:null;
        for(var control:rowFocus)removeWidget(control);rowFocus.clear();
        for(var row:rows)if(!row.kind().equals("info")&&!row.kind().equals("field")){
            var control=new StudioFocusControl(row.id(),inspectorX(),rowTop(row),inspectorRight()-inspectorX(),row.height()-3,
                ()->revealRow(row),event->rowKey(row,event),()->rowDescription(row));
            rowFocus.add(control);addWidget(control);
            if(row.id().equals(retained))setFocused(control);
        }
    }
    private void revealRow(Row row){
        int y=contentTop();for(var value:rows){if(value==row)break;y+=value.height();}
        double target=inspectorEase.target();
        if(y-target<contentTop())target=y-contentTop();
        if(y+row.height()-target>contentBottom())target=y+row.height()-contentBottom();
        inspectorEase.jump(Math.max(0,Math.min(inspectorScrollMax(),target)));inspectorScroll=(int)Math.round(inspectorEase.value());positionFields();
    }
    private String rowDescription(Row row){
        var p=selectedPlacement();if(p==null)return row.label();
        String state=row.kind().equals("toggle")?(toggled(row.id(),p)?"On":"Off"):row.kind().equals("slider")?Math.round(sliderFraction(row.id(),p)*100)+" percent":row.kind().equals("section")?(collapsedInspector.contains(row.id())?"Collapsed":"Expanded"):value(row.id(),p);
        return row.label()+(state.isEmpty()?"":", "+state);
    }
    private double sliderFraction(String id,ClientConfig.HudPlacement p){return switch(id){case "scale"->(p.scale-.35)/2.15;case "textSize"->(p.textSize-.6)/1.4;case "blur"->p.backgroundBlur/12.0;case "opacity"->p.opacity;case "borderOpacity"->p.borderOpacity;case "shadowOpacity"->p.shadowOpacity;default->p.textOpacity;};}
    private boolean rowKey(Row row,net.minecraft.client.input.KeyEvent event){
        var p=selectedPlacement();if(p==null)return false;int key=event.key();
        if(key==GLFW.GLFW_KEY_ENTER||key==GLFW.GLFW_KEY_KP_ENTER||key==GLFW.GLFW_KEY_SPACE){
            if(row.kind().equals("slider"))return true;act(row,inspectorRight()-4);return true;
        }
        if(key!=GLFW.GLFW_KEY_LEFT&&key!=GLFW.GLFW_KEY_RIGHT)return false;
        if(row.kind().equals("slider")){
            double step=row.id().equals("blur")?1/12.0:(event.modifiers()&1)!=0?.1:.01;
            double fraction=Math.max(0,Math.min(1,sliderFraction(row.id(),p)+(key==GLFW.GLFW_KEY_LEFT?-step:step)));
            act(row,sliderLeft()+(sliderRight()-sliderLeft())*fraction);activeSlider=null;save();return true;
        }
        if(row.kind().equals("value")&&dropdownValues(row.id()).isEmpty()){
            act(row,key==GLFW.GLFW_KEY_LEFT?StudioInspectorModel.valueLeft(inspectorX(),inspectorRight())+2:inspectorRight()-2);return true;
        }
        return false;
    }
    private int contentHeight() { return rows.stream().mapToInt(Row::height).sum(); }
    private int inspectorScrollMax() { return Math.max(0,contentHeight()-(contentBottom()-contentTop())); }
    private int libraryScrollMax() { return LIB_W<=0?0:Math.max(0,entries.size()*LIST_ROW-(height-24-LIST_TOP)); }
    private void clampScroll() { inspectorEase.clamp(0,inspectorScrollMax());libraryEase.clamp(0,libraryScrollMax()); }
    private int inspectorX(){return panelX+16;} private int inspectorRight(){return width-30;}
    private int sliderLeft(){return inspectorX()+5;} private int sliderRight(){return inspectorRight()-5;}
    private void updateColorFields() {
        var p=selectedPlacement();if(p==null)return;syncingColorFields=true;
        if(textColorBox!=null)textColorBox.setValue(colorText(p.textArgb));
        if(labelColorBox!=null)labelColorBox.setValue(colorText(p.labelArgb));
        if(backgroundColorBox!=null)backgroundColorBox.setValue(colorText(effectiveBackgroundColor(p)));
        if(borderColorBox!=null)borderColorBox.setValue(colorText(p.borderArgb));
        if(shadowColorBox!=null)shadowColorBox.setValue(colorText(p.shadowArgb));
        syncingColorFields=false;
    }
    private EditBox field(Row row) { return switch(row.id()){case "valueColor"->textColorBox;case "labelColor"->labelColorBox;case "backgroundColor"->backgroundColorBox;case "borderColor"->borderColorBox;case "shadowColor"->shadowColorBox;case "positionX"->positionXBox;case "positionY"->positionYBox;default->null;}; }
    private void positionFields() {
        for(var f:new EditBox[]{textColorBox,labelColorBox,backgroundColorBox,borderColorBox,shadowColorBox,positionXBox,positionYBox})if(f!=null){f.visible=false;f.active=false;}
        int y=contentTop()-inspectorScroll;
        for(var row:rows) {
            var f=field(row);if(f!=null){f.setY(y+28);f.visible=selectedPlacement()!=null&&y>=contentTop()&&y+56<=contentBottom();f.active=f.visible&&(!row.id().startsWith("position")||!selectedPlacement().locked);}
            y+=row.height();
        }
        for(var control:rowFocus)for(var row:rows)if(row.id().equals(control.id)){control.setY(rowTop(row));break;}
        for(var f:new EditBox[]{textColorBox,labelColorBox,backgroundColorBox,borderColorBox,shadowColorBox,positionXBox,positionYBox})if(f!=null&&!f.visible)f.setFocused(false);
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float delta) {
        RaichiClient.HUD.beginEditorFrame();
        long now=System.nanoTime();frameSeconds=frameAt==0?0:(now-frameAt)/1_000_000_000.0;frameAt=now;
        clampScroll();libraryEase.advance(frameSeconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));inspectorEase.advance(frameSeconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));tabEase.advance(frameSeconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));
        inspectorScroll=(int)Math.round(inspectorEase.value());positionFields();
        selectionEase.advance(frameSeconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));guideEase.target(guideX>=0||guideY>=0?1:0);guideEase.advance(frameSeconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));
        if(guideX>=0)lastGuideX=guideX;if(guideY>=0)lastGuideY=guideY;
        if(dragging!=null){lastGuideX=guideX;lastGuideY=guideY;}
        panel(g,panelX,60,width-panelX-12,height-70);
        StudioIcons.draw(g,"Studio",12,68,22,StudioTheme.ACCENT);
        StudioText.heading(g,font,StudioPages.title(page),44,68);
        StudioText.draw(g,font,StudioText.fit(font,propertiesPage()?"Select an element on the canvas, then style it here":"Move, resize and style each element independently",canvasRight()-12,false),12,104,StudioTheme.MUTED,false);
        StudioText.rounded(g,10,196,canvasRight()-8,height-228,9,StudioTheme.FIELD);
        StudioText.roundedOutline(g,10,196,canvasRight()-8,height-228,9,StudioTheme.STROKE);
        g.enableScissor((int)preview.x(),(int)preview.y(),(int)(preview.x()+preview.width()),(int)(preview.y()+preview.height()));try{StudioBackdrop.draw(g,(int)preview.x(),(int)preview.y(),(int)preview.width(),(int)preview.height());}finally{g.disableScissor();}
        g.enableScissor((int)preview.x(),(int)preview.y(),(int)(preview.x()+preview.width()),(int)(preview.y()+preview.height()));g.pose().pushMatrix();
        try {
            g.pose().translate((float)preview.x(),(float)preview.y());g.pose().scale((float)preview.scale(),(float)preview.scale());
            if(RaichiClient.CONFIG.hudGridEnabled){
                int step=Math.max(4,(int)Math.ceil(16/preview.scale()/4)*4);
                for(int x=step;x<gameWidth;x+=step)g.fill(x,0,x+1,gameHeight,0x146E5297);
                for(int y=step;y<gameHeight;y+=step)g.fill(0,y,gameWidth,y+1,0x146E5297);
            }
            RaichiClient.HUD.render(g,true,selected);
            int guideColor=((int)(180*guideEase.value())<<24)|0xB7ABF5;
            if(guideEase.value()>.03){if(lastGuideX>=0)g.fill(lastGuideX,0,lastGuideX+1,gameHeight,guideColor);if(lastGuideY>=0)g.fill(0,lastGuideY,gameWidth,lastGuideY+1,guideColor);}
        } finally {g.pose().popMatrix();g.disableScissor();}
        StudioText.draw(g,font,"HUD canvas",12,174,StudioTheme.MUTED,false);
        var chosen=selectedWidget();
        StudioText.draw(g,font,chosen==null?"Choose an element from Widgets":chosen.label()+" · Drag to move · Corner to resize",12,height-22,StudioTheme.MUTED,false);
        {
            StudioText.draw(g,font,"Selected element",panelX+16,76,StudioTheme.TEXT,true);
            StudioText.rounded(g,panelX+12,100,width-panelX-36,48,8,StudioTheme.RAISED);
            if(chosen!=null){
                StudioIcons.draw(g,chosen.id(),panelX+24,113,22,in.raichi.client.hud.HudPalette.accent(chosen.id()));
                StudioText.draw(g,font,fitText(chosen.label(),width-panelX-88,true),panelX+58,108,StudioTheme.TEXT,true);
                StudioText.draw(g,font,fitText(in.raichi.client.hud.WidgetPresentation.category(chosen.id())+" widget",width-panelX-88,false),panelX+58,128,StudioTheme.MUTED,false);
            }
        }
        StudioGraphics animated=g instanceof StudioGraphics sg?sg:null;float parentOpacity=animated==null?1:animated.opacity();
        if(animated!=null)animated.opacity(parentOpacity*(float)Math.min(tabEase.value(),selectionEase.value()));
        g.pose().pushMatrix();try{g.pose().translate(0,tabSlide());renderInspector(g,mx,my);}finally{g.pose().popMatrix();}
        if(animated!=null)animated.opacity(parentOpacity);
        String saveStatus=pendingSave?"Editing…":"Saved";
        StudioText.draw(g,font,saveStatus,inspectorRight()-StudioText.width(font,saveStatus),height-26,pendingSave?StudioTheme.ACCENT:0xFF79DCC5,false);
        updatePositionFields();
        if(chosen!=null&&(resizing!=null||"scale".equals(activeSlider))) {
            String s=String.format(Locale.ROOT,"%.2fx · %d × %d",selectedPlacement().scale,RaichiClient.HUD.scaledWidth(chosen,gameWidth),RaichiClient.HUD.scaledHeight(chosen,gameWidth));
            int w=StudioText.width(font,s)+34,x=Math.max(4,Math.min(width-w-4,mx+12)),y=Math.max(37,Math.min(height-24,my+15));
            StudioText.rounded(g,x,y,w,20,6,0xFF33294F);StudioIcons.draw(g,"Resize",x+7,y+4,12,StudioTheme.ACCENT);StudioText.draw(g,font,s,x+24,y+6,0xFFF1E9FF,true);
        }
        for(var child:children())if(child instanceof RaichiButton b){String label=b.getMessage().getString();if(b.getY()>=99&&b.getX()>=panelX&&Set.of("General","Layout","Text","Card","Data").contains(label))b.setSelected(tab.equals(label));if(label.equals("Grid"))b.setSelected(RaichiClient.CONFIG.hudGridEnabled);if(label.equals("Snap"))b.setSelected(RaichiClient.CONFIG.hudSnapEnabled);}
        if(animated!=null)animated.opacity(parentOpacity*(float)Math.min(tabEase.value(),selectionEase.value()));
        for(var child:children())if(child instanceof EditBox box&&child!=headerSearch&&box.visible){boolean inspector=propertiesPage()&&box.getX()>=panelX&&box.getY()>=contentTop();if(inspector){g.pose().pushMatrix();g.pose().translate(0,tabSlide());}box.render(g,mx,my,delta);if(inspector)g.pose().popMatrix();}
        if(animated!=null)animated.opacity(parentOpacity);
        for(var child:children())if(child instanceof net.minecraft.client.gui.components.AbstractWidget widget&&!(child instanceof EditBox)&&!isPresentationChrome(widget)){boolean inspector=propertiesPage()&&widget.getX()>=panelX&&widget.getY()>=contentTop();if(inspector){g.pose().pushMatrix();g.pose().translate(0,tabSlide());}widget.render(g,mx,my,delta);if(inspector)g.pose().popMatrix();}
        renderContext(g,mx,my);
        renderInspectorTooltip(g,mx,my);
        if(System.nanoTime()<toastUntil){int tw=StudioText.width(font,toast)+24;StudioText.rounded(g,(width-tw)/2,height-31,tw,23,7,StudioTheme.SELECTED);StudioText.center(g,font,toast,width/2,height-24,StudioTheme.TEXT);}
    }
    private void panel(GuiGraphics g,int x,int y,int w,int h){StudioText.rounded(g,x,y,w,h,7,StudioTheme.PANEL);StudioText.roundedOutline(g,x,y,w,h,7,StudioTheme.STROKE);}
    private void renderLibrary(GuiGraphics g,int mx,int my) {
        g.enableScissor(LIB_X+3,LIST_TOP,LIB_X+LIB_W-5,height-24);
        int offset=(int)Math.round(libraryEase.value());
        for(int i=Math.max(0,offset/LIST_ROW);i<entries.size();i++) {
            int y=LIST_TOP+i*LIST_ROW-offset;if(y>=height-24)break;
            var entry=entries.get(i);
            if(entry.widget()==null) {
                StudioIcons.draw(g,entry.category(),LIB_X+8,y+7,StudioTheme.ACCENT);
                String name=entry.category();while(StudioText.width(font,name)>LIB_W-26&&name.length()>2)name=name.substring(0,name.length()-2)+"…";
                StudioText.draw(g,font,name,LIB_X+23,y+8,0xFFE6DFF8,true);continue;
            }
            var w=entry.widget();boolean chosen=w.id().equals(selected),on=RaichiClient.CONFIG.enabled(w.id());
            boolean hover=mx>=LIB_X+4&&mx<LIB_X+LIB_W-4&&my>=y&&my<y+LIST_ROW;
            if(chosen||hover)StudioText.rounded(g,LIB_X+4,y,LIB_W-11,LIST_ROW-2,5,chosen?StudioTheme.SELECTED:StudioTheme.RAISED);
            if(chosen)StudioText.rounded(g,LIB_X+4,y+5,2,LIST_ROW-12,1,StudioTheme.ACCENT);
            String name=w.label();while(StudioText.width(font,name)>LIB_W-39&&name.length()>2)name=name.substring(0,name.length()-2)+"…";
            StudioText.draw(g,font,name,LIB_X+10,y+8,on?0xFFE3E8F3:0xFF9BA8BC,chosen);
            animatedToggle(g,"lib:"+w.id(),LIB_X+LIB_W-30,y+6,on);
        }g.disableScissor();
        if(filtered.isEmpty())StudioText.draw(g,font,"No matches",LIB_X+8,LIST_TOP+8,StudioTheme.MUTED,false);
        bar(g,LIB_X+LIB_W-5,LIST_TOP,height-24,libraryEase.value(),libraryScrollMax(),height-LIST_TOP-24,entries.size()*LIST_ROW,"library");
    }
    private void renderInspector(GuiGraphics g,int mx,int my) {
        var w=selectedWidget();var p=selectedPlacement();if(w==null||p==null)return;
        int progress=(int)((inspectorRight()-inspectorX())*tabEase.value());
        if(propertiesPage())StudioText.rounded(g,inspectorX(),204,progress,2,1,StudioTheme.ACCENT);
        g.enableScissor(inspectorX()-5,contentTop(),inspectorRight()+1,contentBottom());
        int y=contentTop()-inspectorScroll;
        // Draw complete sections behind their rows so General/Style/Effects read
        // as coherent cards, rather than a loose list of unrelated controls.
        if(tab.equals("General")) {
            int groupY=y,groupHeight=0;
            for(var row:rows) {
                if(row.kind().equals("section")&&groupHeight>0){inspectorCard(g,groupY,groupHeight);groupY+=groupHeight;groupHeight=0;}
                groupHeight+=row.height();
            }
            if(groupHeight>0)inspectorCard(g,groupY,groupHeight);
        }
        for(var row:rows) {
            if(y+row.height()>contentTop()&&y<contentBottom())renderRow(g,row,p,y,mx,my);
            y+=row.height();
        }g.disableScissor();
        bar(g,inspectorRight()+5,contentTop(),contentBottom(),inspectorEase.value(),inspectorScrollMax(),contentBottom()-contentTop(),contentHeight(),"inspector");
    }
    private void inspectorCard(GuiGraphics g,int y,int h){
        StudioText.rounded(g,inspectorX()-5,y,inspectorRight()-inspectorX()+6,h-6,8,0xFF1E1E2B);
        StudioText.roundedOutline(g,inspectorX()-5,y,inspectorRight()-inspectorX()+6,h-6,8,0xFF34313F);
    }
    private void animatedToggle(GuiGraphics g,String id,int x,int y,boolean on) {
        var animation=switches.computeIfAbsent(id,k->{var v=new SmoothValue();v.jump(on?1:0);return v;});
        animation.target(on?1:0);double a=animation.advance(frameSeconds,(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode));
        StudioText.rounded(g,x,y,28,14,7,StudioTheme.blend(StudioTheme.STROKE,StudioTheme.PRIMARY,a));StudioText.shape(g,"circle",x+2+(int)Math.round(a*14),y+2,10,10,0xFFF5F7FC);
    }
    private void renderRow(GuiGraphics g,Row row,ClientConfig.HudPlacement p,int y,int mx,int my) {
        int x=inspectorX(),right=inspectorRight();boolean focused=getFocused() instanceof StudioFocusControl control&&control.id.equals(row.id());boolean hover=focused||mx>=x&&mx<right&&my>=y&&my<y+row.height()-3;
        if(focused)StudioText.roundedOutline(g,x-2,y,right-x+4,row.height()-3,5,StudioTheme.ACCENT);
        if(row.kind().equals("section")) {
            StudioIcons.draw(g,row.id().equals("general")?"Widgets":row.id().equals("style")?"Appearance":"Performance",x+3,y+13,14,StudioTheme.ACCENT);
            StudioText.draw(g,font,row.label(),x+25,y+13,hover?StudioTheme.ACCENT:StudioTheme.TEXT,true);
            StudioText.draw(g,font,collapsedInspector.contains(row.id())?"+":"−",right-10,y+13,StudioTheme.MUTED,true);
            return;
        }
        if(row.kind().equals("button")) {
            StudioText.rounded(g,x,y+2,right-x,32,6,hover?StudioTheme.RAISED:StudioTheme.FIELD);
            StudioText.roundedOutline(g,x,y+2,right-x,32,6,hover?StudioTheme.ACCENT:StudioTheme.STROKE);
            StudioText.center(g,font,StudioText.fit(font,row.label(),right-x-18,true),(x+right)/2,y+12,StudioTheme.TEXT);return;
        }
        if(row.kind().equals("info")){StudioText.draw(g,font,StudioText.fit(font,row.label(),right-x-6,false),x+3,y+8,StudioTheme.MUTED,false);return;}
        if(row.kind().equals("value")) {
            int left=StudioInspectorModel.valueLeft(x,right);
            String label=fitText(row.label(),left-x-8,false);
            StudioText.draw(g,font,label,x+3,y+13,StudioTheme.MUTED,true);
            boolean overControl=hover&&mx>=left;
            StudioText.rounded(g,left,y+4,right-left,30,6,overControl?StudioTheme.RAISED:StudioTheme.FIELD);
            StudioText.roundedOutline(g,left,y+4,right-left,30,6,overControl?0x887845CF:StudioTheme.STROKE);
            String value=fitText(value(row.id(),p),right-left-23,true);
            StudioText.center(g,font,value,(left+right)/2,y+13,StudioTheme.TEXT);
            if(dropdownValues(row.id()).isEmpty()){
                StudioText.draw(g,font,"‹",left+4,y+13,StudioTheme.ACCENT,false);
                StudioText.draw(g,font,"›",right-8,y+13,StudioTheme.ACCENT,false);
            }else{
                g.fill(right-12,y+17,right-6,y+18,StudioTheme.ACCENT);
                g.fill(right-11,y+18,right-7,y+19,StudioTheme.ACCENT);
                g.fill(right-10,y+19,right-8,y+20,StudioTheme.ACCENT);
            }
            return;
        }
        String rowLabel=row.label();int available=right-x-(row.kind().equals("toggle")?39:6);
        if(StudioText.width(font,rowLabel)>available){while(rowLabel.length()>1&&StudioText.width(font,rowLabel+"…")>available)rowLabel=rowLabel.substring(0,rowLabel.length()-1);rowLabel+="…";}
        if(!row.kind().equals("slider"))StudioText.draw(g,font,rowLabel,x+3,y+(row.kind().equals("toggle")?13:6),StudioTheme.MUTED,true);
        if(row.kind().equals("toggle")){animatedToggle(g,row.id(),right-30,y+12,toggled(row.id(),p));return;}
        if(row.kind().equals("field"))return;
        if(row.kind().equals("slider")) {
            double value=switch(row.id()){case "scale"->(p.scale-.35)/2.15;case "textSize"->(p.textSize-.6)/1.4;case "blur"->p.backgroundBlur/12.0;case "opacity"->p.opacity;case "borderOpacity"->p.borderOpacity;case "shadowOpacity"->p.shadowOpacity;default->p.textOpacity;};
            int left=sliderLeft(),end=sliderRight(),fill=left+(int)Math.round((end-left)*value);
            StudioText.rounded(g,left,y+39,end-left,6,3,StudioTheme.STROKE);StudioText.rounded(g,left,y+39,Math.max(1,fill-left),6,3,StudioTheme.ACCENT);StudioText.shape(g,"circle",fill-7,y+35,14,14,0xFFF1E9FF);
            String valueText=row.id().equals("scale")?String.format(Locale.ROOT,"%.2fx",p.scale):row.id().equals("blur")?p.backgroundBlur==0?"Off":p.backgroundBlur+" px":row.id().equals("textSize")?Math.round(p.textSize*100)+"%":Math.round(value*100)+"%";
            int valueWidth=font.width(StudioText.component(valueText,true));
            StudioText.draw(g,font,StudioText.fit(font,row.label(),right-x-valueWidth-20,true),x+3,y+7,StudioTheme.MUTED,true);
            StudioText.rounded(g,right-valueWidth-12,y+3,valueWidth+12,22,5,StudioTheme.FIELD);
            StudioText.draw(g,font,valueText,right-valueWidth-6,y+7,StudioTheme.ACCENT,true);return;
        }
    }
    private String fitText(String text,int available,boolean bold) {
        if(font.width(StudioText.component(text,bold))<=available)return text;
        while(text.length()>1&&font.width(StudioText.component(text+"…",bold))>available)text=text.substring(0,text.length()-1);
        return text+"…";
    }
    private boolean toggled(String id,ClientConfig.HudPlacement p){return switch(id){case "hidden"->p.hidden;case "theme"->!p.appearanceOverride;case "enabled"->RaichiClient.CONFIG.enabled(selected);case "locked"->p.locked;case "bold"->p.bold;case "labelVisible"->p.labelVisible;case "labelBold"->p.labelBold;case "separateLabel"->p.separateLabelStyle;case "shadow"->p.shadow;case "background"->p.background;case "outline"->p.outline;case "depth"->p.cardShadow;case "comparison"->RaichiClient.CONFIG.coordinatesComparison;case "icons"->p.iconVisible;case "motion"->!RaichiClient.CONFIG.reducedMotion;default->false;};}
    private String value(String id,ClientConfig.HudPlacement p){return switch(id){case "visibility"->in.raichi.client.hud.HudVisibility.label(p.visibilityMode);case "anchor"->pretty(p.anchor);case "numberFormat"->pretty(p.numberFormat);case "labelStyle"->pretty(p.labelStyle);case "valueColorMode"->"SMART".equals(p.valueColorMode)?"Smart status":"Custom";case "font"->in.raichi.client.hud.HudAppearance.familyName(p.fontFamily);case "padding"->p.padding+" px";case "lineSpacing"->p.lineSpacing+" px";case "radius"->p.cornerRadius+" px";case "shadowRadius"->p.shadowRadius+" px";case "shadowOffset"->p.shadowOffset+" px";case "alignment"->pretty(p.textAlignment);case "weight"->pretty(in.raichi.client.hud.HudAppearance.weight(p,false));case "labelWeight"->pretty(in.raichi.client.hud.HudAppearance.weight(p,true));case "preset"->!p.background?"Text only":p.outline?"Outline":"Glass";case "dimension"->pretty(RaichiClient.CONFIG.coordinatePrimaryDimension);case "compareDimension"->pretty(RaichiClient.CONFIG.coordinateComparisonDimension);case "falling"->(int)RaichiClient.CONFIG.fallingThresholdBlocks+" blocks";default->"";};}
    private Row rowAt(double y) {
        if(y<contentTop()||y>=contentBottom())return null;
        int local=(int)y-contentTop()+inspectorScroll;
        for(var row:rows){if(local<row.height()-3)return row;local-=row.height();if(local<0)return null;}return null;
    }
    private int rowTop(Row target) {
        int y=contentTop()-inspectorScroll;
        for(var row:rows){if(row==target)return y;y+=row.height();}
        return contentTop();
    }
    private void bar(GuiGraphics g,int x,int top,int bottom,double value,int max,int visible,int total,String pane) {
        if(max<=0)return;var m=ScrollbarMetrics.of(top,bottom,(int)Math.round(value),max,visible,total);
        StudioText.rounded(g,x,top,3,bottom-top,1,0xFF293950);StudioText.rounded(g,x,m.thumbTop(),3,m.thumbHeight(),1,pane.equals(scrollingPane)?0xFFE2D9FF:0xFF8C7CB8);
    }
    private boolean scrollBarClick(double x,double y) {
        if(libraryScrollMax()>0&&x>=LIB_X+LIB_W-8&&x<=LIB_X+LIB_W&&y>=LIST_TOP&&y<height-24)scrollingPane="library";
        else if(inspectorScrollMax()>0&&x>=inspectorRight()+2&&x<=inspectorRight()+12&&y>=contentTop()&&y<contentBottom())scrollingPane="inspector";
        else return false;scrollBarDrag(y);return true;
    }
    private void scrollBarDrag(double y) {
        boolean lib="library".equals(scrollingPane);int top=lib?LIST_TOP:contentTop(),bottom=lib?height-24:contentBottom(),max=lib?libraryScrollMax():inspectorScrollMax();
        var m=ScrollbarMetrics.of(top,bottom,(int)(lib?libraryEase.value():inspectorEase.value()),max,bottom-top,lib?entries.size()*LIST_ROW:contentHeight());
        (lib?libraryEase:inspectorEase).jump(m.scrollAt(y,max));inspectorScroll=(int)Math.round(inspectorEase.value());positionFields();
    }
    public int pointerShape(double x,double y) {
        if(contextOpen&&x>=contextX&&x<contextX+154&&y>=contextY&&y<contextY+CONTEXT.length*24+8)return GLFW.GLFW_HAND_CURSOR;
        if(scrollingPane!=null)return GLFW.GLFW_RESIZE_NS_CURSOR;
        if(resizing!=null)return HudResizeHandles.cursor(resizeHandle);
        if(activeSlider!=null)return GLFW.GLFW_RESIZE_EW_CURSOR;
        if(dragging!=null)return GLFW.GLFW_RESIZE_ALL_CURSOR;
        var w=hit(x,y);
        if(w!=null){if(RaichiClient.CONFIG.placement(w.id()).locked)return GLFW.GLFW_NOT_ALLOWED_CURSOR;
            double hx=preview.hudX(x),hy=preview.hudY(y);int px=RaichiClient.HUD.resolvedX(w,gameWidth),py=RaichiClient.HUD.resolvedY(w,gameHeight,gameWidth);
            int handle=Objects.equals(selected,w.id())?HudResizeHandles.hit(hx,hy,px,py,RaichiClient.HUD.scaledWidth(w,gameWidth),RaichiClient.HUD.scaledHeight(w,gameWidth),5/preview.scale()):-1;
            return handle>=0?HudResizeHandles.cursor(handle):GLFW.GLFW_RESIZE_ALL_CURSOR;}
        if(x>=LIB_X+4&&x<LIB_X+LIB_W-6&&y>=LIST_TOP&&y<height-24&&!filtered.isEmpty())return GLFW.GLFW_HAND_CURSOR;
        Row hovered=rowAt(y);
        if(hovered!=null&&StudioInspectorModel.controlHit(hovered,x,y,rowTop(hovered),inspectorX(),inspectorRight())) {
            if(hovered.kind().equals("field"))return y>=rowTop(hovered)+28?GLFW.GLFW_IBEAM_CURSOR:0;
            if(hovered.kind().equals("info"))return 0;
            return hovered.kind().equals("slider")?GLFW.GLFW_RESIZE_EW_CURSOR:GLFW.GLFW_HAND_CURSOR;
        }
        return 0;
    }
    private Widget hit(double x,double y) {
        if(preview==null||x<preview.x()-5||x>preview.x()+preview.width()+5||y<preview.y()-5||y>preview.y()+preview.height()+5)return null;x=preview.hudX(x);y=preview.hudY(y);
        var selectedWidget=selectedWidget();double radius=5/preview.scale();
        if(selectedWidget!=null&&RaichiClient.CONFIG.enabled(selectedWidget.id())){
            var bounds=RaichiClient.HUD.placementBounds(selectedWidget,gameWidth,gameHeight);
            if(!selectedPlacement().locked&&HudResizeHandles.hit(x,y,bounds.x(),bounds.y(),bounds.width(),bounds.height(),radius)>=0)return selectedWidget;
        }
        var widgets=RaichiClient.HUD.widgets();
        for(int i=widgets.size()-1;i>=0;i--){var w=widgets.get(i);if(!RaichiClient.CONFIG.enabled(w.id())||!RaichiClient.POLICY.allowed(w.id()))continue;
            var bounds=RaichiClient.HUD.placementBounds(w,gameWidth,gameHeight);
            if(x>=bounds.x()&&x<=bounds.x()+bounds.width()&&y>=bounds.y()&&y<=bounds.y()+bounds.height())return w;
        }return null;
    }
    @Override protected boolean studioMouseClicked(MouseButtonEvent event,boolean doubleClick) {
        double x=event.x(),y=event.y();
        if(contextOpen){contextOpen=false;if(event.button()==0&&x>=contextX&&x<contextX+154&&y>=contextY+4&&y<contextY+4+CONTEXT.length*24){int item=(int)(y-contextY-4)/24;contextAction(item);return true;}}
        if(event.button()==0&&scrollBarClick(x,y))return true;
        // Actual widgets get first refusal: search, tab buttons and color fields.
        if(super.studioMouseClicked(event,doubleClick))return true;
        if(x>=LIB_X&&x<LIB_X+LIB_W&&y>=LIST_TOP&&y<height-24) {
            int i=(int)((y-LIST_TOP+libraryEase.value())/LIST_ROW);if(i>=0&&i<entries.size()) {
                var entry=entries.get(i);
                if(entry.widget()==null){if(!collapsed.add(entry.category()))collapsed.remove(entry.category());refreshLibrary();return true;}
                var w=entry.widget();select(w.id());if(x>=LIB_X+LIB_W-30){beforeChange();RaichiClient.CONFIG.modules.put(w.id(),!RaichiClient.CONFIG.enabled(w.id()));selectedPlacement().hidden=false;save();refreshLibrary();}return true;}
        }
        if(x>=inspectorX()&&x<inspectorRight()) {var row=rowAt(y);if(row!=null&&StudioInspectorModel.controlHit(row,x,y,rowTop(row),inspectorX(),inspectorRight())){act(row,x);return true;}}
        var w=hit(x,y);if(w==null)return false;boolean alreadySelected=Objects.equals(selected,w.id());select(w.id());var p=selectedPlacement();
        if(event.button()==1){openContext((int)x,(int)y);return true;}
        if(event.button()==2){beforeChange();p.hidden=!p.hidden;save();return true;}
        if(event.button()!=0||p.locked)return true;
        beforeChange();double hx=preview.hudX(x),hy=preview.hudY(y);int px=RaichiClient.HUD.resolvedX(w,gameWidth),py=RaichiClient.HUD.resolvedY(w,gameHeight,gameWidth),sw=RaichiClient.HUD.scaledWidth(w,gameWidth),sh=RaichiClient.HUD.scaledHeight(w,gameWidth);
        int handle=alreadySelected?HudResizeHandles.hit(hx,hy,px,py,sw,sh,5/preview.scale()):-1;
        RaichiClient.HUD.freezeEditor(true);
        if(handle>=0){resizing=w.id();resizeHandle=handle;resizeStartLeft=px;resizeStartTop=py;resizeStartX=hx;resizeStartY=hy;resizeStartScale=p.scale;resizeStartWidth=sw;resizeStartHeight=sh;}
        else{dragging=w.id();offX=(int)hx-px;offY=(int)hy-py;}return true;
    }
    private void act(Row row,double x) {
        var p=selectedPlacement();if(p==null)return;
        if(row.kind().equals("field")||row.kind().equals("info"))return;
        if(p.locked&&Set.of("scale","anchor","center").contains(row.id())){notifySaved("Unlock this widget to change its placement");return;}
        if(row.kind().equals("section")) {
            if(!collapsedInspector.add(row.id()))collapsedInspector.remove(row.id());
            rebuildRows(false);return;
        }
        var options=dropdownValues(row.id());
        if(!options.isEmpty()){
            String current=switch(row.id()){
                case "font"->p.fontFamily;case "weight"->in.raichi.client.hud.HudAppearance.weight(p,false);case "labelWeight"->in.raichi.client.hud.HudAppearance.weight(p,true);case "valueColorMode"->p.valueColorMode;
                case "visibility"->p.visibilityMode;case "anchor"->p.anchor;case "alignment"->p.textAlignment;case "labelStyle"->p.labelStyle;case "numberFormat"->p.numberFormat;
                case "dimension"->RaichiClient.CONFIG.coordinatePrimaryDimension;default->RaichiClient.CONFIG.coordinateComparisonDimension;
            };
            choose(StudioInspectorModel.valueLeft(inspectorX(),inspectorRight()),rowTop(row)+36,inspectorRight()-StudioInspectorModel.valueLeft(inspectorX(),inspectorRight()),options,current,
                row.id().equals("font")?in.raichi.client.hud.HudAppearance::familyName:row.id().equals("visibility")?in.raichi.client.hud.HudVisibility::label:HudEditorScreen::pretty,
                chosen->{
                    beforeChange();if(StudioInspectorModel.changesAppearance(row.id()))p.appearanceOverride=true;
                    switch(row.id()){
                        case "font"->p.fontFamily=chosen;case "weight"->p.fontWeight=chosen;case "labelWeight"->p.labelWeight=chosen;case "valueColorMode"->p.valueColorMode=chosen;
                        case "visibility"->p.visibilityMode=chosen;case "alignment"->p.textAlignment=chosen;case "labelStyle"->p.labelStyle=chosen;case "numberFormat"->p.numberFormat=chosen;
                        case "dimension"->RaichiClient.CONFIG.coordinatePrimaryDimension=chosen;case "compareDimension"->RaichiClient.CONFIG.coordinateComparisonDimension=chosen;
                        case "anchor"->{var widget=selectedWidget();int px=widget==null?0:RaichiClient.HUD.resolvedX(widget,gameWidth),py=widget==null?0:RaichiClient.HUD.resolvedY(widget,gameHeight,gameWidth);p.anchor=chosen;if(widget!=null)RaichiClient.HUD.setAbsolutePosition(widget,px,py,gameWidth,gameHeight);}
                    }save();
                });return;
        }
        beforeChange();
        if(StudioInspectorModel.changesAppearance(row.id()))p.appearanceOverride=true;
        switch(row.id()) {
            case "theme"->{p.appearanceOverride=!p.appearanceOverride;if(!p.appearanceOverride)in.raichi.client.hud.HudAppearance.copy(RaichiClient.CONFIG.globalHudAppearance,p);updateColorFields();}
            case "enabled"->{RaichiClient.CONFIG.modules.put(selected,!RaichiClient.CONFIG.enabled(selected));p.hidden=false;refreshLibrary();}
            case "scale"->{activeSlider="scale";p.scale=sliderValue(x,.35,2.5);}
            case "blur"->{activeSlider="blur";p.backgroundBlur=(int)Math.round(sliderValue(x,0,12));}
            case "textOpacity"->{activeSlider="textOpacity";p.textOpacity=sliderValue(x,0,1);}
            case "opacity"->{activeSlider="opacity";p.background=true;p.appearanceOverride=true;p.opacity=sliderValue(x,0,1);} case "borderOpacity"->{activeSlider="borderOpacity";p.borderOpacity=sliderValue(x,0,1);} case "shadowOpacity"->{activeSlider="shadowOpacity";p.shadowOpacity=sliderValue(x,0,1);} case "textSize"->{activeSlider="textSize";p.textSize=sliderValue(x,.6,2);}
            case "anchor"->{
                var widget=selectedWidget();
                int px=widget==null?0:RaichiClient.HUD.resolvedX(widget,gameWidth),py=widget==null?0:RaichiClient.HUD.resolvedY(widget,gameHeight,gameWidth);
                p.anchor=cycleValue(Arrays.asList(ANCHORS),p.anchor,x);
                if(widget!=null)RaichiClient.HUD.setAbsolutePosition(widget,px,py,gameWidth,gameHeight);
            }
            case "hidden"->p.hidden=!p.hidden;
            case "center"->{var widget=selectedWidget();if(widget!=null){var bounds=RaichiClient.HUD.placementBounds(widget,gameWidth,gameHeight);RaichiClient.HUD.setAbsolutePosition(widget,(gameWidth-bounds.width())/2,(gameHeight-bounds.height())/2,gameWidth,gameHeight);}}
            case "locked"->p.locked=!p.locked;
            case "font"->p.fontFamily=cycleValue(in.raichi.client.hud.HudAppearance.FAMILIES,p.fontFamily,x);
            case "bold"->{p.bold=!p.bold;p.fontWeight=null;}case "labelBold"->{p.labelBold=!p.labelBold;p.labelWeight=null;}
            case "weight"->p.fontWeight=cycleValue(List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD"),in.raichi.client.hud.HudAppearance.weight(p,false),x);
            case "labelWeight"->p.labelWeight=cycleValue(List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD"),in.raichi.client.hud.HudAppearance.weight(p,true),x);
            case "alignment"->p.textAlignment=cycleValue(List.of("LEFT","CENTER","RIGHT"),p.textAlignment,x); case "icons"->p.iconVisible=!p.iconVisible;
            case "separateLabel"->p.separateLabelStyle=!p.separateLabelStyle;
            case "labelVisible"->p.labelVisible=!p.labelVisible;
            case "labelStyle"->p.labelStyle=cycleValue(List.of("PREFIX","SUFFIX"),p.labelStyle,x);
            case "shadow"->p.shadow=!p.shadow;case "background"->p.background=!p.background;
            case "outline"->p.outline=!p.outline;case "depth"->p.cardShadow=!p.cardShadow;
            case "padding"->p.padding=stepValue(x,p.padding,0,16);
            case "lineSpacing"->p.lineSpacing=stepValue(x,p.lineSpacing,0,12);
            case "radius"->p.cornerRadius=stepValue(x,p.cornerRadius,0,12);case "shadowRadius"->p.shadowRadius=stepValue(x,p.shadowRadius,0,12);case "shadowOffset"->p.shadowOffset=stepValue(x,p.shadowOffset,-8,8);case "copyAppearance"->{appearanceClipboard=p.copy();notifySaved("Appearance copied");}case "pasteAppearance"->{if(appearanceClipboard!=null){in.raichi.client.hud.HudAppearance.copy(appearanceClipboard,p);p.appearanceOverride=true;updateColorFields();notifySaved("Appearance pasted");}else notifySaved("Copy an appearance first");}
            case "reset"->{RaichiClient.CONFIG.resetWidget(selected);updateColorFields();}
            case "preset"->{if(!p.background){p.background=true;p.outline=false;p.opacity=.5;p.padding=5;p.cornerRadius=5;}else if(!p.outline)p.outline=true;else{p.background=false;p.outline=false;}}
            case "palette"->{p.labelArgb=in.raichi.client.hud.HudPalette.accent(selected);p.textArgb="walking".equals(selected)?p.labelArgb:StudioTheme.TEXT;p.separateLabelStyle=true;p.labelBold=false;p.bold=true;p.shadow=false;p.backgroundArgb=0xFF101725;updateColorFields();}
            case "dimension"->RaichiClient.CONFIG.coordinatePrimaryDimension=cycleValue(List.of("CURRENT","OVERWORLD","NETHER","END"),RaichiClient.CONFIG.coordinatePrimaryDimension,x);
            case "numberFormat"->p.numberFormat=cycleValue(List.of("BLOCK","DECIMAL_1","DECIMAL_2"),p.numberFormat,x);
            case "compareDimension"->RaichiClient.CONFIG.coordinateComparisonDimension=cycleValue(List.of("AUTO","OVERWORLD","NETHER","END"),RaichiClient.CONFIG.coordinateComparisonDimension,x);
            case "comparison"->RaichiClient.CONFIG.coordinatesComparison=!RaichiClient.CONFIG.coordinatesComparison;
            case "falling"->RaichiClient.CONFIG.fallingThresholdBlocks=stepValue(x,(int)RaichiClient.CONFIG.fallingThresholdBlocks,1,10);
            case "motion"->RaichiClient.CONFIG.reducedMotion=!RaichiClient.CONFIG.reducedMotion;
            case "coordinateDetails"->minecraft.setScreen(new StudioSectionScreen(parent,"Coordinates"));
            case "keybinds"->minecraft.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(this,minecraft.options));
            case "performance"->minecraft.setScreen(new StudioSectionScreen(this,"Module","performance"));
            case "details"->minecraft.setScreen(ModuleSettingsScreen.forModule(this,selected));
        }save();
    }
    private static List<String> dropdownValues(String id){return switch(id){
        case "visibility"->in.raichi.client.hud.HudVisibility.MODES;
        case "font"->in.raichi.client.hud.HudAppearance.FAMILIES;
        case "weight","labelWeight"->List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD");case "valueColorMode"->List.of("CUSTOM","SMART");
        case "anchor"->Arrays.asList(ANCHORS);case "alignment"->List.of("LEFT","CENTER","RIGHT");
        case "labelStyle"->List.of("PREFIX","SUFFIX");case "numberFormat"->List.of("BLOCK","DECIMAL_1","DECIMAL_2");
        case "dimension"->List.of("CURRENT","OVERWORLD","NETHER","END");case "compareDimension"->List.of("AUTO","OVERWORLD","NETHER","END");default->List.of();
    };}
    private String cycleValue(List<String> values,String current,double x){return StudioInspectorModel.cycle(values,current,StudioInspectorModel.stepDirection(x,inspectorX(),inspectorRight()));}

    private double sliderValue(double x, double min, double max) {
        double t = Math.max(0, Math.min(1, (x - sliderLeft()) / Math.max(1.0, sliderRight() - sliderLeft())));
        return Math.round((min + (max - min) * t) * 100.0) / 100.0;
    }

    private int stepValue(double x, int current, int min, int max) {
        return Math.max(min, Math.min(max, current + StudioInspectorModel.stepDirection(x,inspectorX(),inspectorRight())));
    }

    @Override
    protected boolean studioMouseDragged(MouseButtonEvent event, double dx, double dy) {
        if(scrollingPane!=null){scrollBarDrag(event.y());return true;}
        if (resizing != null) {
            ClientConfig.HudPlacement p=RaichiClient.CONFIG.placement(resizing);
            double factor=HudResizeHandles.ratio(resizeHandle,preview.hudX(event.x())-resizeStartX,preview.hudY(event.y())-resizeStartY,resizeStartWidth,resizeStartHeight);
            p.scale=RaichiClient.HUD.resizedScale(RaichiClient.HUD.widget(resizing),resizeStartScale,factor);
            Widget w=RaichiClient.HUD.widget(resizing);int sw=RaichiClient.HUD.scaledWidth(w,gameWidth),sh=RaichiClient.HUD.scaledHeight(w,gameWidth);
            int h=HudResizeHandles.horizontal(resizeHandle),v=HudResizeHandles.vertical(resizeHandle);
            int x=resizeStartLeft+(h<0?resizeStartWidth-sw:h==0?(resizeStartWidth-sw)/2:0);
            int y=resizeStartTop+(v<0?resizeStartHeight-sh:v==0?(resizeStartHeight-sh)/2:0);
            RaichiClient.HUD.setAbsolutePosition(w,Math.max(0,Math.min(gameWidth-sw,x)),Math.max(0,Math.min(gameHeight-sh,y)),gameWidth,gameHeight);
            return true;
        }
        if (activeSlider != null) {
            ClientConfig.HudPlacement p = selectedPlacement();
            if (p != null) {
                if ("scale".equals(activeSlider)) p.scale = sliderValue(event.x(), .35, 2.5);
                else if ("textOpacity".equals(activeSlider)) p.textOpacity = sliderValue(event.x(), 0, 1);
                else if ("opacity".equals(activeSlider)) {p.background=true;p.appearanceOverride=true;p.opacity=sliderValue(event.x(),0,1);}
                else if ("blur".equals(activeSlider)) p.backgroundBlur = (int)Math.round(sliderValue(event.x(), 0, 12));
                else if ("textSize".equals(activeSlider)) p.textSize = sliderValue(event.x(), .6, 2);
                else if ("borderOpacity".equals(activeSlider)) p.borderOpacity = sliderValue(event.x(), 0, 1);
                else if ("shadowOpacity".equals(activeSlider)) p.shadowOpacity = sliderValue(event.x(), 0, 1);
                return true;
            }
        }
        if (dragging != null) {
            Widget w = RaichiClient.HUD.widget(dragging);
            if (w == null) { dragging = null; return false; }
            int sw = RaichiClient.HUD.scaledWidth(w, gameWidth), sh = RaichiClient.HUD.scaledHeight(w, gameWidth);
            int nx = (int) preview.hudX(event.x()) - offX, ny = (int) preview.hudY(event.y()) - offY;
            var neighbors=RaichiClient.HUD.widgets().stream().filter(other->!other.id().equals(w.id())&&RaichiClient.CONFIG.enabled(other.id())&&!RaichiClient.CONFIG.placement(other.id()).hidden&&RaichiClient.POLICY.allowed(other.id())).map(other->RaichiClient.HUD.placementBounds(other,gameWidth,gameHeight)).toList();
            var result=HudSnap.resolve(nx,ny,sw,sh,gameWidth,gameHeight,6/preview.scale(),RaichiClient.CONFIG.hudSnapEnabled,RaichiClient.CONFIG.hudGridEnabled,neighbors);
            nx=result.x();ny=result.y();guideX=result.guideX();guideY=result.guideY();
            RaichiClient.HUD.setAbsolutePosition(w, nx, ny, gameWidth, gameHeight);
            return true;
        }
        return super.studioMouseDragged(event, dx, dy);
    }

    @Override protected boolean studioMouseScrolled(double x,double y,double horizontal,double vertical) {
        if(x>=panelX && x<=inspectorRight()+12 && y>=contentTop() && y<contentBottom()) {
            inspectorEase.target(inspectorEase.target()-vertical*32); clampScroll(); return true;
        }
        if(x>=LIB_X && x<LIB_X+LIB_W && y>=LIST_TOP) {
            libraryEase.target(libraryEase.target()-vertical*LIST_ROW*2); clampScroll(); return true;
        }
        Widget w=hit(x,y);
        if(w!=null) {
            select(w.id());
            var placement=selectedPlacement();if(placement.locked){notifySaved("Unlock this widget to resize it");return true;}beforeChange();
            placement.scale=Math.max(.35,Math.min(2.5,Math.round((placement.scale+(vertical>0?.1:-.1))*100)/100.0));
            save(); return true;
        }
        return super.studioMouseScrolled(x,y,horizontal,vertical);
    }

    @Override
    protected boolean studioMouseReleased(MouseButtonEvent event) {
        if(scrollingPane!=null){scrollingPane=null;return true;}
        if (resizing != null) { resizing=null;RaichiClient.HUD.freezeEditor(false);save();return true; }
        if (dragging != null) { RaichiClient.HUD.settleWidget(dragging);dragging = null;RaichiClient.HUD.freezeEditor(false); guideX = guideY = -1; save(); return true; }
        if (activeSlider != null) { activeSlider = null; save(); return true; }
        return super.studioMouseReleased(event);
    }

    private static void beforeChange() {
        undo.addLast(snapshot());
        while (undo.size() > 40) undo.removeFirst();
        redo.clear();
    }

    private static Snapshot snapshot() {
        Map<String, Boolean> modules = new LinkedHashMap<>(RaichiClient.CONFIG.modules);
        Map<String, ClientConfig.HudPlacement> hud = new LinkedHashMap<>();
        RaichiClient.CONFIG.hud.forEach((id, p) -> { if (p != null) hud.put(id, p.copy()); });
        return new Snapshot(modules,hud,RaichiClient.CONFIG.coordinatePrimaryDimension,RaichiClient.CONFIG.coordinateComparisonDimension,
            RaichiClient.CONFIG.coordinatesComparison,RaichiClient.CONFIG.fallingThresholdBlocks,RaichiClient.CONFIG.reducedMotion,RaichiClient.CONFIG.globalHudAppearance.copy(),RaichiClient.CONFIG.hudGlobalScale,RaichiClient.CONFIG.hudProfile,RaichiClient.CONFIG.hudAccentBar,RaichiClient.CONFIG.hudSmartInfoPanel);
    }
    static void recordExternalChange(){beforeChange();}

    private void undo() {
        if (undo.isEmpty()) return;
        redo.addLast(snapshot());
        restore(undo.removeLast());
    }

    private void redo() {
        if (redo.isEmpty()) return;
        undo.addLast(snapshot());
        restore(redo.removeLast());
    }

    private void restore(Snapshot state) {
        RaichiClient.CONFIG.modules.clear(); RaichiClient.CONFIG.modules.putAll(state.modules());
        RaichiClient.CONFIG.hud.clear(); state.hud().forEach((id, p) -> RaichiClient.CONFIG.hud.put(id, p.copy()));
        RaichiClient.CONFIG.coordinatePrimaryDimension=state.primaryDimension();
        RaichiClient.CONFIG.coordinateComparisonDimension=state.comparisonDimension();
        RaichiClient.CONFIG.coordinatesComparison=state.comparison();
        RaichiClient.CONFIG.fallingThresholdBlocks=state.falling();
        RaichiClient.CONFIG.reducedMotion=state.reducedMotion();
        RaichiClient.CONFIG.globalHudAppearance=state.globalAppearance().copy();RaichiClient.CONFIG.hudGlobalScale=state.globalScale();RaichiClient.CONFIG.hudProfile=state.profile();RaichiClient.CONFIG.hudAccentBar=state.accentBar();RaichiClient.CONFIG.hudSmartInfoPanel=state.smartPanel();
        RaichiClient.HUD.freezeEditor(false);
        refreshLibrary(); updateColorFields(); save();
    }

    private void notifySaved(String message){toast=message;toastUntil=System.nanoTime()+1_800_000_000L;}
    private void renderInspectorTooltip(GuiGraphics g,int mx,int my){
        var row=mx>=inspectorX()&&mx<inspectorRight()?rowAt(my):null;
        String id=row==null||contextOpen||dragging!=null||resizing!=null||activeSlider!=null?"":row.id();
        if(!id.equals(tooltipRow)){tooltipRow=id;tooltipAt=System.nanoTime();}
        if(id.isEmpty()||System.nanoTime()-tooltipAt<350_000_000L)return;
        String help=switch(id){
            case "scale"->"Resize this widget. Other widgets keep their own size.";
            case "theme"->"Use the global theme, or keep an independent appearance.";
            case "locked"->"Protect position and scale from dragging, resizing, scrolling and position controls.";
            case "positionX","positionY"->"Absolute game GUI pixels, measured from the top-left of the screen. Enter applies; anchors are retained.";
            case "center"->"Center this widget without moving any other widget.";
            case "opacity"->"Adjust the background opacity and show this widget’s card. Text keeps its own opacity.";
            case "blur"->"Optional background blur. Performance mode bypasses this effect.";
            case "valueColor"->"Choose a named color for the live value. Ctrl-click for a custom color.";
            case "labelColor"->"Label color is independent from the live value.";
            case "copyAppearance","pasteAppearance"->"Copies styling without moving the widget or changing its data.";
            case "dimension"->"Overworld and Nether use the 8:1 ratio. The End is a 1:1 reference.";
            default->row.label();
        };
        g.setTooltipForNextFrame(font,java.util.List.of(StudioText.tooltip(help).getVisualOrderText()),net.minecraft.client.gui.screens.inventory.tooltip.DefaultTooltipPositioner.INSTANCE,mx,my,false);
    }
    private void openContext(int x,int y){
        contextOpen=true;contextSelected=0;contextAt=System.nanoTime();
        contextX=Math.max(2,Math.min(width-156,x));contextY=Math.max(38,Math.min(height-CONTEXT.length*24-10,y));
        setFocused(null);narrateContext();
    }
    private void narrateContext(){minecraft.getNarrator().saySystemNow(selectedWidget().label()+", "+(contextSelected==0&&selectedPlacement().locked?"Unlock position":CONTEXT[contextSelected]));}
    private void renderContext(GuiGraphics g,int mx,int my){
        if(!contextOpen)return;double t=(RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode)?1:Math.min(1,(System.nanoTime()-contextAt)/120_000_000.0);float s=(float)(.97+.03*t);
        StudioGraphics animated=g instanceof StudioGraphics sg?sg:null;float parentOpacity=animated==null?1:animated.opacity();
        if(animated!=null)animated.opacity(parentOpacity*(float)(1-Math.pow(1-t,3)));
        g.pose().pushMatrix();try{g.pose().translate(contextX,contextY);g.pose().scale(s,s);
            StudioText.rounded(g,0,0,154,CONTEXT.length*24+8,7,StudioTheme.RAISED);StudioText.roundedOutline(g,0,0,154,CONTEXT.length*24+8,7,StudioTheme.STROKE);
            for(int i=0;i<CONTEXT.length;i++){int y=4+i*24;boolean hover=mx>=contextX&&mx<contextX+154&&my>=contextY+y&&my<contextY+y+24;if(hover||i==contextSelected)StudioText.rounded(g,3,y,148,23,4,StudioTheme.SELECTED);String label=i==0&&selectedPlacement().locked?"Unlock position":CONTEXT[i];StudioText.draw(g,font,label,10,y+8,i==3&&appearanceClipboard==null?StudioTheme.FAINT:StudioTheme.TEXT,i==0);}
        }finally{g.pose().popMatrix();if(animated!=null)animated.opacity(parentOpacity);}
    }
    private void contextAction(int item){switch(item){case 0->act(new Row("locked","","toggle"),0);case 1->{beforeChange();RaichiClient.CONFIG.modules.put(selected,false);save();notifySaved("Widget hidden · Undo available");}case 2->act(new Row("copyAppearance","","button"),0);case 3->act(new Row("pasteAppearance","","button"),0);case 4->act(new Row("reset","","button"),0);case 5->minecraft.setScreen(new HudEditorScreen(parent,selected,"Properties"));}}
    private void save() { pendingSave=true; editedAt=System.nanoTime(); }
    private void flushSave() {
        if (!pendingSave) return;
        try { RaichiClient.CONFIG.save(); pendingSave=false; }
        catch (Throwable error) { RaichiClient.reportError("hud-studio-save", error); }
    }
    @Override public void tick() {
        super.tick();
        if(pendingSave && dragging==null && resizing==null && activeSlider==null && System.nanoTime()-editedAt>250_000_000L) flushSave();
    }

    private static String nextAnchor(String current) {
        String value = current == null ? "TOP_LEFT" : current.toUpperCase(Locale.ROOT);
        for (int i = 0; i < ANCHORS.length; i++) if (ANCHORS[i].equals(value)) return ANCHORS[(i + 1) % ANCHORS.length];
        return ANCHORS[0];
    }

    private static String pretty(String value) {
        if(value==null)return "Top left";
        String lower=value.toLowerCase(Locale.ROOT).replace('_',' ');
        StringBuilder label=new StringBuilder(lower.length());boolean capitalize=true;
        for(int i=0;i<lower.length();i++){
            char c=lower.charAt(i);
            label.append(capitalize?Character.toUpperCase(c):c);
            capitalize=Character.isWhitespace(c);
        }
        return label.toString();
    }
    private static int effectiveBackgroundColor(ClientConfig.HudPlacement p) {
        return p.backgroundArgb == 0 ? RaichiClient.CONFIG.hudBackgroundArgb : p.backgroundArgb;
    }
    private static String colorText(int color) { return String.format(Locale.ROOT, "#%06X", color & 0xFFFFFF); }
    private static int nextColor(int current) {
        for (int i = 0; i < SWATCHES.length; i++) if ((SWATCHES[i] & 0xFFFFFF) == (current & 0xFFFFFF)) return SWATCHES[(i + 1) % SWATCHES.length];
        return SWATCHES[0];
    }
    private static Integer parseColor(String value) {
        if (value == null) return null;
        String s = value.trim().replace("#", "");
        if (s.length() == 3) s = "" + s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
        if (s.length() != 6) return null;
        try { return 0xFF000000 | Integer.parseInt(s, 16); }
        catch (NumberFormatException ignored) { return null; }
    }

    @Override public void removed(){RaichiClient.HUD.freezeEditor(false);flushSave();super.removed();}

    @Override
    protected void closeStudio() {
        save(); flushSave();RaichiClient.HUD.freezeEditor(false);
        try { minecraft.setScreen(parent); }
        catch (Throwable error) { RaichiClient.reportError("hud-studio-close", error); }
    }

    @Override
    public boolean keyPressed(net.minecraft.client.input.KeyEvent event) {
        if(hasChoicePopup())return super.keyPressed(event);
        if(contextOpen){
            if(event.key()==GLFW.GLFW_KEY_ESCAPE){contextOpen=false;return true;}
            if(event.key()==GLFW.GLFW_KEY_UP||event.key()==GLFW.GLFW_KEY_DOWN){contextSelected=Math.floorMod(contextSelected+(event.key()==GLFW.GLFW_KEY_UP?-1:1),CONTEXT.length);narrateContext();return true;}
            if(event.key()==GLFW.GLFW_KEY_ENTER||event.key()==GLFW.GLFW_KEY_SPACE){contextOpen=false;contextAction(contextSelected);return true;}
            return true;
        }
        if(headerSearch!=null&&headerSearch.isFocused())return super.keyPressed(event);
        if (RaichiClient.matchesHudStudioKey(event)) { onClose(); return true; }
        if((positionXBox!=null&&positionXBox.isFocused())||(positionYBox!=null&&positionYBox.isFocused())){
            if(event.key()==GLFW.GLFW_KEY_ENTER||event.key()==GLFW.GLFW_KEY_KP_ENTER){setFocused(null);positionXBox.setFocused(false);positionYBox.setFocused(false);updatePositionFields();save();return true;}
            return super.keyPressed(event);
        }
        if ((textColorBox != null && textColorBox.isFocused()) || (backgroundColorBox != null && backgroundColorBox.isFocused()) || (labelColorBox != null && labelColorBox.isFocused()) || (widgetSearch != null && widgetSearch.isFocused()) || (borderColorBox!=null&&borderColorBox.isFocused()) || (shadowColorBox!=null&&shadowColorBox.isFocused())) return super.keyPressed(event);
        if ((event.modifiers() & 2) != 0 && event.key() == 90) { undo(); return true; }
        if ((event.modifiers() & 2) != 0 && event.key() == 89) { redo(); return true; }
        if((event.modifiers()&GLFW.GLFW_MOD_CONTROL)!=0&&event.key()==GLFW.GLFW_KEY_S){
            save();flushSave();notifySaved(RaichiClient.CONFIG.saveFailed()?"Could not save · use Retry save":"Layout saved");return true;
        }
        if(event.key()==GLFW.GLFW_KEY_LEFT_BRACKET||event.key()==GLFW.GLFW_KEY_RIGHT_BRACKET){
            var visible=RaichiClient.HUD.widgets().stream().filter(w->RaichiClient.CONFIG.enabled(w.id())&&!RaichiClient.CONFIG.placement(w.id()).hidden).toList();
            if(!visible.isEmpty()){int index=0;for(int n=0;n<visible.size();n++)if(visible.get(n).id().equals(selected)){index=n;break;}
                select(visible.get(Math.floorMod(index+(event.key()==GLFW.GLFW_KEY_RIGHT_BRACKET?1:-1),visible.size())).id());setFocused(null);
                minecraft.getNarrator().saySystemNow(selectedWidget().label()+", selected. Arrow keys move, Shift moves ten pixels. Menu opens widget actions.");
            }return true;
        }
        if(getFocused() instanceof StudioFocusControl)return super.keyPressed(event);
        Widget widget=selectedWidget();
        if(widget!=null&&(event.key()==GLFW.GLFW_KEY_MENU||event.key()==GLFW.GLFW_KEY_F10&&(event.modifiers()&1)!=0)){
            openContext(propertiesPage()?inspectorX(): (int)preview.x()+20,propertiesPage()?contentTop():(int)preview.y()+20);return true;
        }
        if (widget != null && !selectedPlacement().locked && event.key() >= 262 && event.key() <= 265) {
            beforeChange(); int step=(event.modifiers() & 1) != 0 ? 10 : 1;
            int x=RaichiClient.HUD.resolvedX(widget,gameWidth),y=RaichiClient.HUD.resolvedY(widget,gameHeight,gameWidth);
            if(event.key()==262)x+=step; if(event.key()==263)x-=step; if(event.key()==264)y+=step; if(event.key()==265)y-=step;
            RaichiClient.HUD.setAbsolutePosition(widget,x,y,gameWidth,gameHeight); save(); return true;
        }
        return super.keyPressed(event);
    }
}
