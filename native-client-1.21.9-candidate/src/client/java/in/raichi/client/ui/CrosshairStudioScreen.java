package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.Tooltip;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import org.lwjgl.glfw.GLFW;
import java.util.*;
import java.util.function.Supplier;

/** Dedicated drawing, preset and simple-control pages; sharing contains only crosshair data. */
public class CrosshairStudioScreen extends StudioScreen {
    private record Preset(String name,String style,int size,int gap,int thickness,boolean dot,String pattern) {
        Preset(String name,String style,int size,int gap,int thickness,boolean dot){this(name,style,size,gap,thickness,dot,null);}
        static Preset pixels(String name,String code){return new Preset(name,"CUSTOM",5,0,1,false,CrosshairCode.decode(code).pattern());}
    }
    private static final List<Preset> PRESETS=List.of(
        new Preset("Vanilla","VANILLA",5,3,1,false),new Preset("Precision","CROSS",5,2,1,false),
        new Preset("Open cross","CROSS",7,4,1,false),new Preset("Compact","TINY",5,1,1,false),
        new Preset("Center dot","DOT",3,0,1,false),new Preset("Focus ring","RING",5,0,1,true),
        new Preset("Chevron","CHEVRON",6,2,1,false),new Preset("Bold cross","CROSS",5,3,2,true),
        Preset.pixels("Pixel plus","LCCH-7-CATij0AgAA"),Preset.pixels("Rounded dot","LCCH-5-7v/vAA"),
        Preset.pixels("Pixel ring","LCCH-9-OIgIipgzoiAiOAA"),Preset.pixels("Boxed","LCCH-9-/iJGjPg+YsSI/gA"),
        Preset.pixels("Heart","LCCH-12-AAAAGMN7/u///u///Ic/8AEO"),new Preset("Fine cross","CROSS",4,2,1,true));
    private final Screen parent;
    private final List<AbstractWidget> controls=new ArrayList<>();
    private final List<StudioFocusControl> presetFocus=new ArrayList<>();
    private final Map<AbstractWidget,Integer> baseY=new LinkedHashMap<>();
    private final Map<RaichiButton,Supplier<String>> labels=new LinkedHashMap<>();
    private final Map<StudioEditBox,String> colorLabels=new LinkedHashMap<>();
    private final ArrayDeque<String> undoPatterns=new ArrayDeque<>();
    private final SmoothValue scroll=new SmoothValue(),entrance=new SmoothValue();
    private int savedSlot=1;
    private String page="Simple",toast="",previewScene="World";
    private int controlsX,controlsWidth,previewWidth,contentEnd,maxScroll,gridX,gridY,cellSize;
    private int previousX=-1,previousY=-1,strokeButton=-1;
    private long animatedAt,toastUntil,changedAt;
    private boolean mirrorX,mirrorY,previewOnly,dirty,barDragging,followPreview=true;
    public CrosshairStudioScreen(Screen parent){super(Component.literal("Crosshair Studio"));this.parent=parent;}
    @Override protected void initStudio(){
        controlsWidth=Math.max(280,Math.min(350,(int)(width*.46)));controlsX=width-controlsWidth-16;previewWidth=controlsX-20;buildControls();
    }
    private void buildControls(){
        for(var w:controls)if(w instanceof StudioValueSlider slider)slider.flush();
        clearStudioWidgets();controls.clear();presetFocus.clear();baseY.clear();labels.clear();colorLabels.clear();
        StudioNavigation.add(this,parent,width,"Crosshair",this::addRenderableWidget);
        addRenderableWidget(RaichiButton.create(Component.literal("Done"),b->onClose()).bounds(width-88,12,76,30).build());
        var resetScope=SettingsResets.feature("Crosshair","crosshair","General");
        var defaults=RaichiButton.create(Component.literal(SettingsResets.canUndo(resetScope)?"Undo reset":"Defaults"),b->{
            flush();var scope=SettingsResets.feature("Crosshair","crosshair","General");
            String feedback=SettingsResets.canUndo(scope)?SettingsResets.undo(scope):SettingsResets.apply(scope);buildControls();notifySaved(feedback);
        }).bounds(width-224,12,124,30).variant(RaichiButton.Variant.NAV).build();defaults.setIcon("Reset");
        defaults.setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip("Restore crosshair settings. Saved crosshairs and your drawing are kept; Undo reset restores previous settings.")));addRenderableWidget(defaults);
        int tx=8;
        for(String tab:List.of("Simple","Presets","Custom","Saved")){
            var b=RaichiButton.create(Component.literal(tab),clicked->{flush();page=tab;previewOnly=false;scroll.jump(0);entrance.jump(0);buildControls();}).bounds(tx,120,104,30).build();
            b.setSelected(page.equals(tab));addRenderableWidget(b);tx+=112;
        }
        if(page.equals("Presets"))for(int i=0;i<PRESETS.size();i++){
            final int index=i;int w=(previewWidth-30)/2,h=presetHeight();var preset=PRESETS.get(i);
            var focus=new StudioFocusControl("Preset "+preset.name,18+i%2*(w+10),190+i/2*(h+8),w,h,()->{},e->{
                if(e.key()==GLFW.GLFW_KEY_ENTER||e.key()==GLFW.GLFW_KEY_SPACE){selectPreset(index);return true;}return false;
            },()->preset.name+" crosshair preset"+(presetSelected(preset)?", selected":""));presetFocus.add(focus);addRenderableWidget(focus);
        }
        int y=182;
        y=toggle("Enable crosshair",()->RaichiClient.CONFIG.enabled("crosshair"),()->RaichiClient.CONFIG.modules.put("crosshair",!RaichiClient.CONFIG.enabled("crosshair")),y);
        if(page.equals("Simple")){
            y=selector("Shape",CrosshairRenderer.STYLES.subList(0,6),()->RaichiClient.CONFIG.crosshairStyle,v->RaichiClient.CONFIG.crosshairStyle=v,y);
            y=slider("Size",1,16,1,RaichiClient.CONFIG.crosshairSize,v->{editableReticle();RaichiClient.CONFIG.crosshairSize=(int)v;},v->(int)v+" px",y);
            y=slider("Gap",0,12,1,RaichiClient.CONFIG.crosshairGap,v->{editableReticle();RaichiClient.CONFIG.crosshairGap=(int)v;},v->(int)v+" px",y);
            y=slider("Thickness",1,6,1,RaichiClient.CONFIG.crosshairThickness,v->{editableReticle();RaichiClient.CONFIG.crosshairThickness=(int)v;},v->(int)v+" px",y);
            y=toggle("Center dot",()->RaichiClient.CONFIG.crosshairDot,()->{editableReticle();RaichiClient.CONFIG.crosshairDot=!RaichiClient.CONFIG.crosshairDot;},y);
        }else if(page.equals("Custom")){
            y=button(()->"Use drawn crosshair",()->{RaichiClient.CONFIG.crosshairStyle="CUSTOM";RaichiClient.CONFIG.modules.put("crosshair",true);notifySaved("Drawn crosshair selected");},y);
            y=slider("Drawing size",1,64,1,CrosshairPattern.side(RaichiClient.CONFIG.crosshairPattern),v->{rememberPattern();RaichiClient.CONFIG.crosshairPattern=CrosshairPattern.resize(RaichiClient.CONFIG.crosshairPattern,(int)v,RaichiClient.CONFIG.crosshairResizeStretch);},v->(int)v+" × "+(int)v,y);
            y=toggle("Stretch drawing when resizing",()->RaichiClient.CONFIG.crosshairResizeStretch,()->RaichiClient.CONFIG.crosshairResizeStretch=!RaichiClient.CONFIG.crosshairResizeStretch,y);
            y=toggle("Mirror horizontally",()->mirrorX,()->mirrorX=!mirrorX,y);
            y=toggle("Mirror vertically",()->mirrorY,()->mirrorY=!mirrorY,y);
            y=button(()->previewOnly?"Show drawing grid":"Preview without grid",()->previewOnly=!previewOnly,y);
            y=button(()->"Undo drawing",this::undoDrawing,y);
            y=button(()->"Clear drawing",()->{rememberPattern();RaichiClient.CONFIG.crosshairPattern=CrosshairPattern.empty(CrosshairPattern.side(RaichiClient.CONFIG.crosshairPattern));notifySaved("Drawing cleared · Undo available");},y);
        }
        if(!page.equals("Custom"))y=button(()->"Edit current shape as pixels",()->{
            rememberPattern();var c=RaichiClient.CONFIG;if(!c.crosshairStyle.equals("CUSTOM"))c.crosshairPattern=CrosshairPattern.fromShape(c.crosshairStyle,c.crosshairSize,c.crosshairThickness,c.crosshairGap,c.crosshairDot);
            c.crosshairStyle="CUSTOM";page="Custom";previewOnly=false;scroll.jump(0);entrance.jump(0);buildControls();notifySaved("Shape copied to the drawing grid · Undo available");
        },y);
        y=toggle("Follow cursor in preview",()->followPreview,()->followPreview=!followPreview,y);
        y=selector("Scale",CrosshairCode.SCALES,()->RaichiClient.CONFIG.crosshairScaleMode,v->{editableReticle();RaichiClient.CONFIG.crosshairScaleMode=v;},y);
        y=toggle("Independent width and height",()->RaichiClient.CONFIG.crosshairIndependentDimensions,()->{editableReticle();var c=RaichiClient.CONFIG;c.crosshairIndependentDimensions=!c.crosshairIndependentDimensions;if(c.crosshairIndependentDimensions)c.crosshairWidth=c.crosshairHeight=c.crosshairSize;changed();buildControls();},y);
        if(RaichiClient.CONFIG.crosshairIndependentDimensions){
            y=slider("Width",1,16,1,RaichiClient.CONFIG.crosshairWidth,v->{editableReticle();RaichiClient.CONFIG.crosshairWidth=(int)v;},v->(int)v+" units",y);
            y=slider("Height",1,16,1,RaichiClient.CONFIG.crosshairHeight,v->{editableReticle();RaichiClient.CONFIG.crosshairHeight=(int)v;},v->(int)v+" units",y);
        }
        y=toggle("Dynamic bow charge",()->RaichiClient.CONFIG.crosshairDynamicBow,()->{editableReticle();RaichiClient.CONFIG.crosshairDynamicBow=!RaichiClient.CONFIG.crosshairDynamicBow;},y);
        y=toggle("Dynamic attack cooldown",()->RaichiClient.CONFIG.crosshairDynamicAttack,()->{editableReticle();RaichiClient.CONFIG.crosshairDynamicAttack=!RaichiClient.CONFIG.crosshairDynamicAttack;},y);
        y=toggle("Elytra flight marker",()->RaichiClient.CONFIG.crosshairElytraMarker,()->RaichiClient.CONFIG.crosshairElytraMarker=!RaichiClient.CONFIG.crosshairElytraMarker,y);
        y=toggle("Held firework count while gliding",()->RaichiClient.CONFIG.crosshairFireworkIndicator,()->RaichiClient.CONFIG.crosshairFireworkIndicator=!RaichiClient.CONFIG.crosshairFireworkIndicator,y);
        y=selector("Firework alignment",List.of("LEFT","RIGHT"),()->RaichiClient.CONFIG.crosshairFireworkAlignment,v->RaichiClient.CONFIG.crosshairFireworkAlignment=v,y);
        y=slider("Firework horizontal offset",-120,120,1,RaichiClient.CONFIG.crosshairFireworkOffsetX,v->RaichiClient.CONFIG.crosshairFireworkOffsetX=(int)v,v->(int)v+" px",y);
        y=slider("Firework vertical offset",-120,120,1,RaichiClient.CONFIG.crosshairFireworkOffsetY,v->RaichiClient.CONFIG.crosshairFireworkOffsetY=(int)v,v->(int)v+" px",y);
        y=selector("Color mode",CrosshairCode.COLOR_MODES,()->RaichiClient.CONFIG.crosshairColorMode,v->{editableReticle();RaichiClient.CONFIG.crosshairColorMode=v;changed();buildControls();},y);
        y=color("Default color",()->RaichiClient.CONFIG.crosshairArgb,v->{editableReticle();RaichiClient.CONFIG.crosshairArgb=v;},y);
        if("DYNAMIC".equals(RaichiClient.CONFIG.crosshairColorMode)){
            y=color("Enemy color",()->RaichiClient.CONFIG.crosshairEnemyArgb,v->RaichiClient.CONFIG.crosshairEnemyArgb=v,y);
            y=color("Friendly color",()->RaichiClient.CONFIG.crosshairFriendlyArgb,v->RaichiClient.CONFIG.crosshairFriendlyArgb=v,y);
        }
        y=slider("Opacity",0,1,.01,RaichiClient.CONFIG.crosshairOpacity,v->{editableReticle();RaichiClient.CONFIG.crosshairOpacity=v;},v->Math.round(v*100)+"%",y);
        y=toggle("Outline",()->RaichiClient.CONFIG.crosshairOutline,()->{editableReticle();RaichiClient.CONFIG.crosshairOutline=!RaichiClient.CONFIG.crosshairOutline;},y);
        y=selector("Third person",CrosshairCode.THIRD_PERSON,()->RaichiClient.CONFIG.crosshairThirdPersonMode,v->RaichiClient.CONFIG.crosshairThirdPersonMode=v,y);
        if(page.equals("Saved")){
            y=selector("Saved slot",List.of("1","2","3","4","5","6","7","8"),()->String.valueOf(savedSlot),v->savedSlot=Integer.parseInt(v),y);
            y=button(()->"Save current design to slot "+savedSlot,()->{var entries=savedDesigns();entries[savedSlot-1]=CrosshairCode.encode(design());RaichiClient.CONFIG.crosshairSavedDesigns=String.join("\n",entries);notifySaved("Design saved to slot "+savedSlot);},y);
            y=button(()->"Load slot "+savedSlot,()->{String code=savedDesigns()[savedSlot-1];if(code.isBlank()){notifySaved("This slot is empty");return;}try{CrosshairCode.apply(RaichiClient.CONFIG,CrosshairCode.decode(code));buildControls();notifySaved("Design loaded · slot "+savedSlot);}catch(IllegalArgumentException error){notifySaved("Saved design is invalid");}},y);
            y=button(()->"Clear slot "+savedSlot,()->{var entries=savedDesigns();entries[savedSlot-1]="";RaichiClient.CONFIG.crosshairSavedDesigns=String.join("\n",entries);notifySaved("Saved slot cleared");},y);
        }
        y=button(()->"Copy Raichi design code",()->{minecraft.keyboardHandler.setClipboard(CrosshairCode.encode(design()));notifySaved("Raichi crosshair code copied");},y);
        y=button(()->"Copy Lunar-compatible drawing",()->{String pattern=RaichiClient.CONFIG.crosshairStyle.equals("CUSTOM")?RaichiClient.CONFIG.crosshairPattern:CrosshairPattern.fromShape(RaichiClient.CONFIG.crosshairStyle,RaichiClient.CONFIG.crosshairSize,RaichiClient.CONFIG.crosshairThickness,RaichiClient.CONFIG.crosshairGap,RaichiClient.CONFIG.crosshairDot);minecraft.keyboardHandler.setClipboard(CrosshairCode.encodeLunar(pattern));notifySaved("LCCH pixels copied · colors and options use RCH3");},y);
        y=button(()->"Import Raichi / Lunar code",this::importCode,y);
        y=button(()->"Reset simple settings",()->{
            var c=RaichiClient.CONFIG;c.crosshairStyle="CROSS";c.crosshairSize=5;c.crosshairGap=3;c.crosshairThickness=1;
            c.crosshairArgb=0xFFFFFFFF;c.crosshairOpacity=1;c.crosshairOutline=true;c.crosshairDot=false;c.crosshairColorMode="STATIC";c.crosshairScaleMode="1X";c.crosshairIndependentDimensions=false;c.crosshairDynamicBow=false;c.crosshairDynamicAttack=false;c.crosshairElytraMarker=false;c.crosshairFireworkIndicator=false;
            changed();buildControls();notifySaved("Simple settings reset · drawing retained");
        },y);
        contentEnd=y;maxScroll=Math.max(0,y-(height-28));scroll.clamp(0,maxScroll);entrance.target(1);
    }
    private static String[] savedDesigns(){String[] out=new String[8];Arrays.fill(out,"");String[] rows=RaichiClient.CONFIG.crosshairSavedDesigns.split("\n",-1);System.arraycopy(rows,0,out,0,Math.min(8,rows.length));return out;}
    private void addControl(AbstractWidget w){controls.add(w);baseY.put(w,w.getY());addRenderableWidget(w);}
    private int button(Supplier<String> label,Runnable action,int y){
        var b=RaichiButton.create(Component.literal(label.get()),clicked->{action.run();changed();}).bounds(controlsX,y,controlsWidth,34).build();labels.put(b,label);addControl(b);return y+42;
    }
    private int toggle(String label,Supplier<Boolean> state,Runnable action,int y){
        var b=RaichiButton.create(Component.literal(label),clicked->{action.run();changed();}).bounds(controlsX,y,controlsWidth,34).build();b.setToggle(state);addControl(b);return y+42;
    }
    private int selector(String label,List<String> values,Supplier<String> selected,java.util.function.Consumer<String> action,int y){
        return button(()->label+": "+pretty(selected.get()),()->choose(controlsX,y-(int)Math.round(scroll.value())+35,controlsWidth,values,selected.get(),CrosshairStudioScreen::pretty,v->{action.accept(v);changed();}),y);
    }
    private int slider(String label,double min,double max,double step,double initial,java.util.function.DoubleConsumer action,java.util.function.DoubleFunction<String> format,int y){
        addControl(new StudioValueSlider(controlsX,y,controlsWidth,label,min,max,step,initial,v->{action.accept(v);changed();},format));return y+56;
    }
    private int color(String label,java.util.function.IntSupplier value,java.util.function.IntConsumer action,int y){
        var box=new StudioEditBox(font,controlsX,y+28,controlsWidth,30,Component.literal(label));box.setMaxLength(7);box.setValue(String.format(Locale.ROOT,"#%06X",value.getAsInt()&0xFFFFFF));box.setColorField();
        box.setTooltip(Tooltip.create(StudioText.tooltip("Choose a named color. Ctrl-click to enter a custom color code.")));box.setTooltipDelay(java.time.Duration.ofMillis(350));
        box.setResponder(text->{if(text.matches("#?[0-9a-fA-F]{6}")){action.accept(0xFF000000|Integer.parseInt(text.replace("#",""),16));changed();}});colorLabels.put(box,label);addControl(box);return y+70;
    }
    @Override protected void renderStudio(GuiGraphics g,int mx,int my,float dt){
        long now=System.nanoTime();double seconds=animatedAt==0?0:(now-animatedAt)/1_000_000_000.0;animatedAt=now;
        boolean instant=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;scroll.advance(seconds,instant);entrance.advance(seconds,instant);
        StudioText.heading(g,font,"Crosshair",16,57);StudioText.draw(g,font,"Shape, draw and share your reticle.",16,89,StudioTheme.MUTED,false);
        for(var child:children())if(child instanceof AbstractWidget w&&!isPresentationChrome(w)&&!controls.contains(w))w.render(g,mx,my,dt);
        StudioText.rounded(g,8,158,previewWidth,height-187,8,StudioTheme.PANEL);StudioText.roundedOutline(g,8,158,previewWidth,height-187,8,StudioTheme.STROKE);
        StudioText.rounded(g,controlsX-8,158,controlsWidth+16,height-187,8,StudioTheme.PANEL);StudioText.draw(g,font,"APPEARANCE & SHARING",controlsX+2,168,StudioTheme.ACCENT,true);
        if(page.equals("Presets"))renderPresets(g,mx,my);
        else if(page.equals("Custom")&&!previewOnly)renderGrid(g,mx,my);
        else{
            int px=14,py=187,pw=previewWidth-12,ph=height-305;g.enableScissor(px,py,px+pw,py+ph);
            try{
                if(previewScene.equals("World"))StudioBackdrop.draw(g,px,py,pw,ph);
                else if(previewScene.equals("Landscape"))StudioBackdrop.landscape(g,px,py,pw,ph);
                else g.fill(px,py,px+pw,py+ph,previewScene.equals("Light")?0xFFDFE3EA:0xFF121219);
                boolean tracking=followPreview&&mx>=px&&mx<px+pw&&my>=py&&my<py+ph;
                CrosshairRenderer.draw(g,tracking?mx:px+pw/2,tracking?my:py+ph/2);
            }finally{g.disableScissor();}
            renderSceneChoices(g,mx,my);
            StudioText.draw(g,font,"LIVE DESIGN PREVIEW",19,168,StudioTheme.ACCENT,true);StudioText.draw(g,font,pretty(RaichiClient.CONFIG.crosshairStyle)+" · "+pretty(RaichiClient.CONFIG.crosshairColorMode),20,height-58,StudioTheme.TEXT,true);
        }
        int offset=(int)Math.round(scroll.value()-6*(1-entrance.value()));labels.forEach((b,label)->b.setMessage(Component.literal(label.get())));
        g.enableScissor(controlsX-3,182,width-13,height-28);
        try{for(var w:controls){w.setY(baseY.get(w)-offset);w.visible=w.getBottom()>182&&w.getY()<height-28;if(w.visible){if(w instanceof StudioEditBox box&&colorLabels.containsKey(box))StudioText.draw(g,font,colorLabels.get(box),controlsX+3,w.getY()-22,StudioTheme.MUTED,false);w.render(g,mx,my,dt);}}}finally{g.disableScissor();}
        if(maxScroll>0)StudioText.scrollbar(g,width-10,182,height-28,offset,maxScroll);
        StudioText.draw(g,font,"Autosave · RCH3: complete design · RCH1/2: legacy · LCCH: pixels",10,height-19,StudioTheme.FAINT,false);
        if(now<toastUntil){int w=Math.min(width-24,StudioText.width(font,toast)+24);StudioText.rounded(g,(width-w)/2,height-58,w,27,7,StudioTheme.SELECTED);StudioText.center(g,font,toast,width/2,height-50,StudioTheme.TEXT);}
    }
    private int presetHeight(){return Math.max(40,(height-192)/((PRESETS.size()+1)/2)-8);}
    private boolean presetSelected(Preset p){
        var c=RaichiClient.CONFIG;
        return p.style.equals(c.crosshairStyle)&&(p.pattern!=null?p.pattern.equals(c.crosshairPattern):p.size==c.crosshairSize&&p.gap==c.crosshairGap&&p.thickness==c.crosshairThickness&&p.dot==c.crosshairDot);
    }
    private void selectPreset(int index){
        var p=PRESETS.get(index);var c=RaichiClient.CONFIG;
        c.crosshairStyle=p.style;c.crosshairSize=p.size;c.crosshairGap=p.gap;c.crosshairThickness=p.thickness;c.crosshairDot=p.dot;c.crosshairIndependentDimensions=false;
        if(p.pattern!=null){rememberPattern();c.crosshairPattern=p.pattern;}
        c.modules.put("crosshair",true);changed();notifySaved(p.name+" selected · all settings remain editable");
    }
    /** Native reticle keeps native rendering. Editing geometry/color opts into the owned reticle. */
    private void editableReticle(){if("VANILLA".equals(RaichiClient.CONFIG.crosshairStyle)){RaichiClient.CONFIG.crosshairStyle="CROSS";notifySaved("Custom cross selected for appearance editing");}}
    private void renderSceneChoices(GuiGraphics g,int mx,int my){
        int w=(previewWidth-40)/4,y=height-106;String[] scenes={"World","Landscape","Light","Dark"};
        for(int i=0;i<scenes.length;i++){
            int x=18+i*(w+6);boolean selected=scenes[i].equals(previewScene),hover=mx>=x&&mx<x+w&&my>=y&&my<y+34;
            StudioText.rounded(g,x,y,w,34,6,selected?StudioTheme.SELECTED:hover?StudioTheme.CARD_HOVER:StudioTheme.RAISED);
            StudioText.roundedOutline(g,x,y,w,34,6,selected?StudioTheme.ACCENT:StudioTheme.STROKE);
            StudioText.center(g,font,StudioText.fit(font,scenes[i],w-8,true),x+w/2,y+11,selected?StudioTheme.TEXT:StudioTheme.MUTED);
        }
    }
    public int pointerShape(double x,double y){
        if(page.equals("Custom")&&!previewOnly&&inGrid(x,y))return GLFW.GLFW_CROSSHAIR_CURSOR;
        if((page.equals("Simple")||previewOnly)&&x>=18&&x<previewWidth&&y>=height-106&&y<height-72)return GLFW.GLFW_HAND_CURSOR;
        if(page.equals("Presets")){
            int w=(previewWidth-30)/2,h=presetHeight();for(int i=0;i<PRESETS.size();i++){
                int px=18+i%2*(w+10),py=190+i/2*(h+8);if(x>=px&&x<px+w&&y>=py&&y<py+h)return GLFW.GLFW_HAND_CURSOR;
            }
        }return 0;
    }
    private void renderPresets(GuiGraphics g,int mx,int my){
        StudioText.draw(g,font,"STARTING DESIGNS",19,168,StudioTheme.ACCENT,true);int gap=10,w=(previewWidth-30)/2,h=presetHeight();
        for(int i=0;i<PRESETS.size();i++){
            var p=PRESETS.get(i);int x=18+i%2*(w+gap),y=190+i/2*(h+8);boolean hovered=mx>=x&&mx<x+w&&my>=y&&my<y+h;
            boolean selected=presetSelected(p);
            StudioText.rounded(g,x,y,w,h,7,selected?StudioTheme.SELECTED:hovered?StudioTheme.CARD_HOVER:StudioTheme.RAISED);StudioText.roundedOutline(g,x,y,w,h,7,selected?StudioTheme.ACCENT:StudioTheme.STROKE);
            if(p.pattern!=null)CrosshairRenderer.previewPattern(g,x+w/2,y+14,p.pattern,18);
            else {g.pose().pushMatrix();try{g.pose().translate(x+w/2,y+14);g.pose().scale(.75f,.75f);CrosshairRenderer.previewPreset(g,0,0,p.style,p.size,p.thickness,p.gap,p.dot);}finally{g.pose().popMatrix();}}
            if(presetFocus.get(i).isFocused())StudioText.roundedOutline(g,x-2,y-2,w+4,h+4,8,StudioTheme.ACCENT);
            StudioText.center(g,font,p.name,x+w/2,y+h-16,StudioTheme.TEXT);
        }
    }
    private void renderGrid(GuiGraphics g,int mx,int my){
        int gridSide=CrosshairPattern.side(RaichiClient.CONFIG.crosshairPattern);
        StudioText.draw(g,font,gridSide+" × "+gridSide+" DRAWING GRID",19,168,StudioTheme.ACCENT,true);
        cellSize=Math.max(1,Math.min((previewWidth-34)/gridSide,(height-326)/gridSide));int side=gridSide*cellSize;gridX=8+(previewWidth-side)/2;gridY=196;
        String pattern=RaichiClient.CONFIG.crosshairPattern;
        for(int y=0;y<gridSide;y++)for(int x=0;x<gridSide;x++){
            int px=gridX+x*cellSize,py=gridY+y*cellSize;boolean hovered=mx>=px&&mx<px+cellSize&&my>=py&&my<py+cellSize;
            int color=CrosshairPattern.filled(pattern,x,y)?RaichiClient.CONFIG.crosshairArgb:hovered?StudioTheme.SELECTED:(x+y)%2==0?StudioTheme.FIELD:StudioTheme.RAISED;g.fill(px,py,px+Math.max(1,cellSize-1),py+Math.max(1,cellSize-1),color);
        }
        int center=gridSide/2;g.submitOutline(gridX+center*cellSize,gridY+center*cellSize,cellSize,cellSize,0x88BAA2F5);
        StudioText.draw(g,font,"Left: draw · Right: erase · Delete: clear",20,gridY+side+13,StudioTheme.TEXT,false);StudioText.draw(g,font,"Tab: preview · Ctrl+Z: undo · optional mirrors",20,gridY+side+30,StudioTheme.MUTED,false);
        CrosshairRenderer.thumbnail(g,8+previewWidth/2,height-62,40);
    }
    @Override protected boolean studioMouseClicked(MouseButtonEvent e,boolean twice){
        if(e.button()==0&&(page.equals("Simple")||previewOnly)){
            int w=(previewWidth-40)/4;String[] scenes={"World","Landscape","Light","Dark"};
            for(int i=0;i<scenes.length;i++){int x=18+i*(w+6);if(e.x()>=x&&e.x()<x+w&&e.y()>=height-106&&e.y()<height-72){previewScene=scenes[i];return true;}}
        }
        if(e.x()>=0&&page.equals("Custom")&&!previewOnly&&inGrid(e.x(),e.y())&&(e.button()==0||e.button()==1)){rememberPattern();strokeButton=e.button();previousX=previousY=-1;paint(e.x(),e.y());setFocused(null);return true;}
        if(e.button()==0&&page.equals("Presets")&&e.x()>=0&&e.x()<controlsX-8){
            int w=(previewWidth-30)/2,h=presetHeight();for(int i=0;i<PRESETS.size();i++){
                int x=18+i%2*(w+10),y=190+i/2*(h+8);if(e.x()>=x&&e.x()<x+w&&e.y()>=y&&e.y()<y+h){selectPreset(i);setFocused(presetFocus.get(i));return true;}
            }
        }
        if(e.button()==0&&maxScroll>0&&e.x()>=width-15&&e.y()>=182&&e.y()<height-28){barDragging=true;dragBar(e.y());return true;}
        if(e.x()>=controlsX-3&&(e.y()<182||e.y()>=height-28)){setFocused(null);return true;}
        return super.studioMouseClicked(e,twice);
    }
    private boolean inGrid(double x,double y){int side=CrosshairPattern.side(RaichiClient.CONFIG.crosshairPattern);return cellSize>0&&x>=gridX&&x<gridX+cellSize*side&&y>=gridY&&y<gridY+cellSize*side;}
    private void paint(double x,double y){
        if(!inGrid(x,y)){previousX=previousY=-1;return;}
        int gx=(int)(x-gridX)/cellSize,gy=(int)(y-gridY)/cellSize,startX=previousX<0?gx:previousX,startY=previousY<0?gy:previousY,steps=Math.max(Math.abs(gx-startX),Math.abs(gy-startY));String pattern=RaichiClient.CONFIG.crosshairPattern;
        for(int n=0;n<=steps;n++){double t=steps==0?1:(double)n/steps;pattern=CrosshairPattern.paint(pattern,(int)Math.round(startX+(gx-startX)*t),(int)Math.round(startY+(gy-startY)*t),strokeButton==0,mirrorX,mirrorY);}
        RaichiClient.CONFIG.crosshairPattern=pattern;RaichiClient.CONFIG.crosshairStyle="CUSTOM";changed();previousX=gx;previousY=gy;
    }
    private void rememberPattern(){undoPatterns.addLast(RaichiClient.CONFIG.crosshairPattern);while(undoPatterns.size()>32)undoPatterns.removeFirst();}
    private void undoDrawing(){if(undoPatterns.isEmpty()){notifySaved("No earlier drawing in this session");return;}RaichiClient.CONFIG.crosshairPattern=undoPatterns.removeLast();changed();notifySaved("Drawing restored");}
    private void dragBar(double y){var m=ScrollbarMetrics.of(182,height-28,(int)scroll.value(),maxScroll,height-210,contentEnd-182);scroll.jump(m.scrollAt(y,maxScroll));}
    @Override protected boolean studioMouseDragged(MouseButtonEvent e,double dx,double dy){if(strokeButton>=0){paint(e.x(),e.y());return true;}if(barDragging){dragBar(e.y());return true;}return super.studioMouseDragged(e,dx,dy);}
    @Override protected boolean studioMouseReleased(MouseButtonEvent e){if(strokeButton>=0){strokeButton=-1;previousX=previousY=-1;flush();return true;}if(barDragging){barDragging=false;return true;}return super.studioMouseReleased(e);}
    @Override protected boolean studioMouseScrolled(double x,double y,double h,double v){if(x>=controlsX&&y>=182&&y<height-28){scroll.target(scroll.target()-v*36);scroll.clamp(0,maxScroll);return true;}return super.studioMouseScrolled(x,y,h,v);}
    @Override public boolean keyPressed(KeyEvent e){
        if(page.equals("Custom")&&!headerSearch.isFocused()&&!(getFocused() instanceof StudioEditBox)&&!hasChoicePopup()){
            if(e.key()==GLFW.GLFW_KEY_DELETE){rememberPattern();RaichiClient.CONFIG.crosshairPattern=CrosshairPattern.empty(CrosshairPattern.side(RaichiClient.CONFIG.crosshairPattern));changed();notifySaved("Drawing cleared · Ctrl+Z to restore");return true;}
            if(e.key()==GLFW.GLFW_KEY_TAB){previewOnly=!previewOnly;return true;}
            if(e.key()==GLFW.GLFW_KEY_Z&&(e.modifiers()&GLFW.GLFW_MOD_CONTROL)!=0){undoDrawing();return true;}
        }return super.keyPressed(e);
    }
    private CrosshairCode.Design design(){return CrosshairCode.capture(RaichiClient.CONFIG);}
    private void importCode(){
        try{
            var d=CrosshairCode.decode(minecraft.keyboardHandler.getClipboard());var c=RaichiClient.CONFIG;rememberPattern();
            CrosshairCode.apply(c,d);c.modules.put("crosshair",true);
            page=d.style().equals("CUSTOM")?"Custom":"Simple";scroll.jump(0);changed();buildControls();notifySaved("Crosshair imported · editable settings retained");
        }catch(IllegalArgumentException error){notifySaved("Invalid or unsupported Raichi / LCCH code");}
    }
    private void changed(){dirty=true;changedAt=System.nanoTime();}
    private void flush(){if(dirty){RaichiClient.CONFIG.save();dirty=false;}}
    private void notifySaved(String text){toast=text;toastUntil=System.nanoTime()+1_800_000_000L;}
    private static String pretty(String v){if(v==null||v.isBlank())return "Default";String text=v.toLowerCase(Locale.ROOT).replace('_',' ');return Character.toUpperCase(text.charAt(0))+text.substring(1);}
    @Override public void tick(){super.tick();for(var w:controls)if(w instanceof StudioValueSlider slider)slider.flushIfIdle();if(dirty&&strokeButton<0&&System.nanoTime()-changedAt>250_000_000L)flush();}
    @Override public void removed(){for(var w:controls)if(w instanceof StudioValueSlider slider)slider.flush();flush();super.removed();}
    @Override protected void closeStudio(){flush();minecraft.setScreen(parent);}
}
