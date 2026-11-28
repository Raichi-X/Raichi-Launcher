import in.raichi.client.ui.ScrollbarMetrics;
import in.raichi.client.ui.StudioCatalogLayout;
import in.raichi.client.ui.StudioHubLayout;
import in.raichi.client.ui.StudioMotion;
import in.raichi.client.ui.StudioNavigationHistory;
import in.raichi.client.ui.StudioTheme;
import in.raichi.client.hud.HudContentLayout;
import in.raichi.client.hud.HudPreviewViewport;
import in.raichi.client.ui.HudPreviewTransform;

/** Dependency-free regression checks for real production UI math. */
public final class PremiumUiChecks {
    private static int checks;
    private static final long MS=1_000_000L;
    private static final long NOW=1_000_000_000L;

    public static void main(String[] args) {
        tweenChecks();
        transitionChecks();
        catalogChecks();
        hubChecks();
        navigationChecks();
        armorChecks();
        previewViewportChecks();
        scrollbarChecks();
        paletteChecks();
        System.out.println("PASS: "+checks+" premium UI checks (tween reversal, motion bounds, catalog geometry, scrollbar endpoints, palette). No Minecraft classes required.");
    }

    private static void previewViewportChecks(){
        for(int viewportWidth:new int[]{480,800,1280,3840})for(int viewportHeight:new int[]{270,450,720,2160})
            for(int width:new int[]{100,600,1000,1600})for(int height:new int[]{48,190,420,900}){
                var stage=HudPreviewViewport.fit(16,174,width,height,viewportWidth,viewportHeight);
                require(stage.viewportWidth()==viewportWidth&&stage.viewportHeight()==viewportHeight,"A wide dashboard never invents a shorter HUD viewport");
                require(stage.x()>=15.999&&stage.y()>=173.999&&stage.projectX(viewportWidth)<=16+width+.001&&stage.projectY(viewportHeight)<=174+height+.001,"The complete HUD viewport fits inside its dashboard stage");
                require(Math.abs(stage.localX(stage.projectX(37.5))-37.5)<.0001&&Math.abs(stage.localY(stage.projectY(82.25))-82.25)<.0001,"Painting and hit testing share the same reversible transform");
                require(stage.contains(stage.projectX(viewportWidth*.5),stage.projectY(viewportHeight*.5)),"The center of the actual HUD remains selectable");
                require(!stage.contains(stage.x()-1,stage.y()-1),"Letterbox space never selects a widget");
            }
        var wide=HudPreviewViewport.fit(0,0,1000,190,800,450);
        require(wide.viewportHeight()==450&&wide.viewportHeight()>800*190/1000,"The reported extra-wide preview cannot compress bottom anchors into potion effects");
        var editor4k=HudPreviewTransform.fit(3840,2160,0,0,100,80);
        require(editor4k.width()<=100&&editor4k.height()<=80&&editor4k.scale()>0,"A4Kviewport fits a thin editor preview without the former minimum-scale overflow");
        require(Math.abs(editor4k.hudX(editor4k.x()+123*editor4k.scale())-123)<.0001&&Math.abs(editor4k.hudY(editor4k.y()+456*editor4k.scale())-456)<.0001,"The4Keditor fit retains a precise pointer inverse below5percent scale");
    }

    private static void hubChecks(){
        for(int width:new int[]{1008,1280,1600})for(int height:new int[]{632,720,1080})for(int count:new int[]{4,5}){
            var layout=StudioHubLayout.of(width,height,count);
            near(layout.columns(),count<=4?2:3,"HUD equipment has more horizontal room while five-item groups retain three columns");
            for(int i=0;i<count;i++){
                require(layout.cardX(i)>=layout.left(),"HUD widget card stays within the preview column");
                require(layout.cardX(i)+layout.cardWidth()<=layout.inspectorX()-16,"HUD widget card retains a separate inspector gutter");
                require(layout.cardY(i)+layout.cardHeight()<=layout.bottom(),"Focused HUD group fits its measured content extent");
                if(i%layout.columns()>0)near(layout.cardX(i)-layout.cardX(i-1)-layout.cardWidth(),12,"HUD widget cards have a distinct12pixel separation");
            }
        }
    }

    private static void navigationChecks(){
        var history=new StudioNavigationHistory<Object>(3);
        Object hud=new Object(),visuals=new Object(),world=new Object(),particles=new Object();
        require(history.back()==null&&history.forward()==null,"Empty navigation has no destination");
        history.visit(hud);history.visit(visuals);history.visit(world);
        require(history.back()==visuals&&history.forward()==world,"Mouse history visits each prior and next page");
        history.visit(world);near(history.size(),3,"Resize/reinitialization cannot duplicate the current page");
        history.visit(visuals);require(history.forward()==world,"Explicit Back button preserves the Forward destination");
        history.back();history.visit(particles);
        require(history.forward()==null,"A new branch discards its stale Forward destination");
        history.visit(world);history.visit(hud);near(history.size(),3,"Navigation memory is bounded");
        require(history.back()==world&&history.back()==particles&&history.back()==null,"Pruned navigation cannot revisit a discarded screen");
        history.clear();require(history.current()==null&&history.size()==0,"A new Studio visit clears previous screen history");
    }

    private static void armorChecks(){
        for(int count:new int[]{1,4,6})for(int numberWidth:new int[]{0,20,38})for(int line:new int[]{9,14,20})for(boolean protection:new boolean[]{false,true}){
            var horizontal=HudContentLayout.armor(false,count,numberWidth,0,line,true,protection);
            var vertical=HudContentLayout.armor(true,count,numberWidth,0,line,true,protection);
            require(horizontal.cellWidth()==vertical.cellWidth(),"Armor orientation preserves each native icon and below-icon value cell");
            require(vertical.width()==vertical.cellWidth(),"Vertical armor uses one compact cell instead of a side label column");
            require(vertical.rowHeight()>=21+line+(protection?line+4:0),"Vertical armor reserves the durability text below its icon");
            require(vertical.height()==count*vertical.rowHeight()-6,"Vertical armor has consistent spacing without trailing empty gutter");
        }
    }

    private static void tweenChecks() {
        var tween=new StudioMotion.Tween();
        near(tween.sample(1,NOW,150*MS,false),0,"Tween starts from its visible value");
        double middle=tween.sample(1,NOW+75*MS,150*MS,false);
        require(middle>0&&middle<1,"Tween produces intermediate values");
        near(tween.sample(0,NOW+75*MS,150*MS,false),middle,"Reversing at the same instant is continuous");
        double reversed=tween.sample(0,NOW+100*MS,150*MS,false);
        require(reversed<middle&&reversed>0,"Reversal moves toward its new target");
        near(tween.sample(0,NOW+225*MS,150*MS,false),0,"Reversal completes within its duration");
        near(tween.sample(1,NOW+226*MS,150*MS,true),1,"Reduced motion jumps immediately");
        near(tween.sample(0,NOW+227*MS,150*MS,true),0,"Reduced motion reverses immediately");
        tween.jump(.35);
        near(tween.sample(.35,NOW,150*MS,false),.35,"Jump resets a previous in-flight transition");
        near(tween.sample(Double.NaN,NOW,150*MS,true),0,"Non-finite target is contained");
        near(tween.sample(1,NOW,0,false),1,"Zero duration is immediate");
        for(int frameMs:new int[]{4,7,16,33,100}) {
            var value=new StudioMotion.Tween();double previous=0;
            value.sample(1,NOW,150*MS,false);
            for(int t=frameMs;t<200;t+=frameMs) {
                double current=value.sample(1,NOW+t*MS,150*MS,false);
                require(current>=previous&&current<=1,"Tween is monotonic and bounded at "+frameMs+" ms frames");
                previous=current;
            }
            near(value.sample(1,NOW+200*MS,150*MS,false),1,"Tween settles regardless of frame rate");
        }
        var rapid=new StudioMotion.Tween();
        for(int t=0;t<1000;t+=9) {
            double value=rapid.sample((t/9)%2,NOW+t*MS,150*MS,false);
            require(value>=0&&value<=1,"Rapid retargeting never overshoots");
        }
    }

    private static void transitionChecks() {
        double previous=0;
        for(long t=-10;t<=320;t++) {
            var frame=StudioMotion.frame(false,t*MS,-1,false);
            bounded(frame.backdropOpacity(),"Open backdrop");bounded(frame.frameOpacity(),"Open frame");bounded(frame.contentOpacity(),"Open content");
            require(frame.frameOpacity()>=previous,"Opening is monotonic");
            require(frame.panelScale()>=.972&&frame.panelScale()<=1,"Opening stays inside the current 2.8 percent scale envelope");
            require(frame.contentShift()>=0&&frame.contentShift()<=12,"Content translation stays inside the current 12 pixel envelope");
            previous=frame.frameOpacity();
        }
        var open=StudioMotion.frame(false,290*MS,-1,false);
        near(open.frameOpacity(),1,"Full opening completes at 290 ms");near(open.panelScale(),1,"Settled frame uses exact unit scale");
        previous=1;
        for(long t=0;t<=190;t++) {
            var frame=StudioMotion.frame(false,500*MS,t*MS,false);
            bounded(frame.frameOpacity(),"Close frame");require(frame.frameOpacity()<=previous,"Closing is monotonic");previous=frame.frameOpacity();
        }
        near(previous,0,"Closing matches the screen's 190 ms contract");
        for(long t=0;t<=230;t++) {
            var frame=StudioMotion.frame(true,t*MS,-1,false);
            near(frame.frameOpacity(),1,"Page switches preserve the frame");near(frame.backdropOpacity(),1,"Page switches preserve the backdrop");near(frame.panelScale(),1,"Page switches do not rescale the frame");
        }
        near(StudioMotion.frame(true,230*MS,-1,false).contentOpacity(),1,"Page content settles at 230 ms");
        var instant=StudioMotion.frame(false,0,-1,true);
        near(instant.frameOpacity(),1,"Reduced-motion frame is immediately visible");near(instant.contentShift(),0,"Reduced-motion content has no translation");near(instant.panelScale(),1,"Reduced-motion frame has no scale animation");
    }

    private static void catalogChecks() {
        // Exercise the normalized Studio canvas from real landscape, ultrawide,
        // portrait, and high-GUI-scale viewport dimensions.
        for(int[] viewport:new int[][]{{320,180},{640,360},{960,540},{1280,720},{1920,1080},{2560,1440},{3440,1440},{720,1280}}) {
            double presentation=Math.min(viewport[0]/1280.0,viewport[1]/720.0);
            int width=(int)Math.round(viewport[0]/presentation)-184-88;
            int height=(int)Math.round(viewport[1]/presentation)-88;
            require(width>=1008&&height>=632,"Normalized Studio preserves its current inset canvas");
            var layout=StudioCatalogLayout.of(width,height,236);
            near(layout.columns(),3,"The library presents three readable columns on normalized canvases");
            checkCatalog(layout,width,200);
            for(int count:new int[]{0,1,2,3,4,7,18,57,200}) {
                int max=layout.maxScroll(count);
                require(max>=0,"Catalog scroll never becomes negative");
                if(count==0){near(max,0,"Empty catalog has no scroll");continue;}
                int lastBottom=layout.y(count-1)+StudioCatalogLayout.CARD_HEIGHT;
                require(lastBottom-max<=layout.bottom(),"Final card can be scrolled fully into view");
                if(max>0)near(lastBottom-max,layout.bottom(),"Last row ends at the viewport edge at max scroll");
            }
        }
        for(int width:new int[]{360,480,640,679,680,719,720,916,959,960,1008,1600}){
            var layout=StudioCatalogLayout.of(width,632,236);
            near(layout.columns(),width<680?1:width<960?2:3,"Libraries adapt without reducing card content below its readable width");
            checkCatalog(layout,width,80);
        }
        var standard=StudioCatalogLayout.of(1008,632,236);
        require(standard.y(5)+StudioCatalogLayout.CARD_HEIGHT<=standard.bottom(),"Six cards fit without a clipped action row");
        near(standard.maxScroll(6),0,"A six-result library needs no scrolling");
        require(standard.cardWidth()>=300,"Three-column cards preserve a readable description width");
    }

    private static void checkCatalog(StudioCatalogLayout layout,int width,int count) {
        require(layout.cardWidth()>=280,"Catalog card width supports the heading, switch, description and settings action");
        for(int i=0;i<count;i++) {
            require(layout.x(i)>=12,"Card respects the left margin");
            require(layout.x(i)+layout.cardWidth()<=width-18,"Card respects the right margin");
            require(layout.y(i)>=layout.top(),"Card row starts inside content");
            if(i%layout.columns()!=0)require(layout.x(i)-layout.x(i-1)-layout.cardWidth()==layout.gap(),"Adjacent cards preserve their gap");
            if(i>=layout.columns())near(layout.y(i)-layout.y(i-layout.columns()),StudioCatalogLayout.ROW_STEP,"Rows preserve their separation");
        }
    }

    private static void scrollbarChecks() {
        for(int track:new int[]{1,8,18,36,200,600})for(int max:new int[]{0,1,20,4000}) {
            for(int offset:new int[]{-100,0,max/2,max,max+100}) {
                var metrics=ScrollbarMetrics.of(20,20+track,offset,max,track,track+max);
                require(metrics.thumbHeight()>=1&&metrics.thumbHeight()<=track,"Scrollbar thumb stays within the track");
                require(metrics.thumbTop()>=20&&metrics.thumbTop()+metrics.thumbHeight()<=20+track,"Scrollbar thumb position stays within bounds");
                near(metrics.scrollAt(-1000,max),0,"Scrollbar drag clamps above its track");
                near(metrics.scrollAt(10000,max),max,"Scrollbar drag clamps below its track");
            }
        }
    }

    private static void paletteChecks() {
        near(StudioTheme.blend(0x11223344,0xFF998877,0),0x11223344,"Color interpolation preserves the start alpha");
        near(StudioTheme.blend(0x11223344,0xFF998877,1),0xFF998877,"Color interpolation preserves the end alpha");
        near(StudioTheme.alpha(0xFFABCDEF,-20),0x00ABCDEF,"Alpha clamps below zero");
        near(StudioTheme.alpha(0xFFABCDEF,300),0xFFABCDEF,"Alpha clamps above 255");
        require(contrast(StudioTheme.TEXT,StudioTheme.PANEL)>=7,"Primary text maintains strong panel contrast");
        require(contrast(StudioTheme.MUTED,StudioTheme.PANEL)>=4.5,"Secondary text remains readable");
        require(contrast(0xFFFFFFFF,StudioTheme.PRIMARY)>=4.5,"Primary button label contrast");
        require(contrast(0xFFFFFFFF,StudioTheme.PRIMARY_HOVER)>=4.5,"Hovered primary button label contrast");
    }

    private static double contrast(int a,int b){double x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
    private static double luminance(int c){return channel(c>>16&255)*.2126+channel(c>>8&255)*.7152+channel(c&255)*.0722;}
    private static double channel(int c){double v=c/255.0;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);}
    private static void bounded(double value,String label){require(Double.isFinite(value)&&value>=0&&value<=1,label+" remains finite and bounded");}
    private static void near(double actual,double expected,String label){require(Math.abs(actual-expected)<1e-8,label+" (actual "+actual+", expected "+expected+")");}
    private static void require(boolean condition,String label){checks++;if(!condition)throw new AssertionError(label);}
}
