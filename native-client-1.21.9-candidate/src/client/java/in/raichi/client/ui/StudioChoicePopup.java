package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.Function;
/** Modal keyboard-operable choice list. Large registries filter on input, never every frame. */
public final class StudioChoicePopup {
    // Use Minecraft's backend-specific keys; menu cursor roles are adapted per port.
    private static final int KEY_ESCAPE=com.mojang.blaze3d.platform.InputConstants.KEY_ESCAPE,KEY_ENTER=com.mojang.blaze3d.platform.InputConstants.KEY_RETURN,KEY_TAB=com.mojang.blaze3d.platform.InputConstants.KEY_TAB,KEY_BACKSPACE=com.mojang.blaze3d.platform.InputConstants.KEY_BACKSPACE,KEY_DELETE=com.mojang.blaze3d.platform.InputConstants.KEY_DELETE,KEY_DOWN=com.mojang.blaze3d.platform.InputConstants.KEY_DOWN,KEY_UP=com.mojang.blaze3d.platform.InputConstants.KEY_UP,KEY_HOME=com.mojang.blaze3d.platform.InputConstants.KEY_HOME,KEY_END=com.mojang.blaze3d.platform.InputConstants.KEY_END,KEY_KP_ENTER=com.mojang.blaze3d.platform.InputConstants.KEY_NUMPADENTER,KEY_SPACE=com.mojang.blaze3d.platform.InputConstants.KEY_SPACE;
    private static final int ARROW_CURSOR=0x00036001,IBEAM_CURSOR=0x00036002,HAND_CURSOR=0x00036004;
    private static final int ROW=25,PAD=5;
    private final int x,y,w,h,visible,rowsTop;
    private final boolean searchable;
    private final List<String> values;
    private List<String> matches;
    private final Function<String,String> label;
    private final Consumer<String> commit;
    private final String selected;
    private String query="";
    private final long opened=System.nanoTime();
    private long filteredAt;
    private int focus,start;
    public StudioChoicePopup(int left,int top,int requestedWidth,int screenWidth,int screenHeight,List<String> values,String selected,Function<String,String> label,Consumer<String> commit){
        if(values.isEmpty())throw new IllegalArgumentException("Selector needs options");
        this.values=List.copyOf(values);this.matches=this.values;this.selected=selected;this.label=label;this.commit=commit;
        searchable=values.size()>24;rowsTop=PAD+(searchable?30:0);
        visible=Math.min(values.size(),Math.max(1,Math.min(8,(screenHeight-52-rowsTop)/ROW)));
        w=Math.max(140,Math.min(requestedWidth,screenWidth-16));h=rowsTop+visible*ROW+PAD;
        x=Math.max(8,Math.min(screenWidth-w-8,left));y=Math.max(38,Math.min(screenHeight-h-8,top));
        focus=Math.max(0,values.indexOf(selected));revealFocus();
    }
    public boolean contains(double px,double py){return px>=x&&px<x+w&&py>=y&&py<y+h;}
    public int pointer(double px,double py){if(!contains(px,py))return ARROW_CURSOR;if(searchable&&py<y+rowsTop)return IBEAM_CURSOR;return matches.isEmpty()?ARROW_CURSOR:HAND_CURSOR;}
    /** Closing a popup never commits unless an actual result row was clicked. */
    public boolean click(double px,double py,int button){
        if(!contains(px,py))return true;
        if(button!=0)return false;
        int index=start+(int)(py-y-rowsTop)/ROW;
        if(py>=y+rowsTop&&py<y+h-PAD&&index>=0&&index<matches.size()){commit.accept(matches.get(index));return true;}
        return false;
    }
    private void filter(){
        String previous=matches.isEmpty()?selected:matches.get(Math.min(focus,matches.size()-1));
        String q=query.toLowerCase(Locale.ROOT);
        matches=q.isBlank()?values:values.stream().filter(value->value.toLowerCase(Locale.ROOT).contains(q)||label.apply(value).toLowerCase(Locale.ROOT).contains(q)).toList();
        focus=Math.max(0,matches.indexOf(previous));start=0;revealFocus();filteredAt=System.nanoTime();narrate();
    }
    public void type(int codepoint){
        if(!searchable||!Character.isValidCodePoint(codepoint)||Character.isISOControl(codepoint)||query.length()>=64)return;
        query+=new String(Character.toChars(codepoint));filter();
    }
    public boolean key(int key,boolean shift){
        if(key==KEY_ESCAPE){if(!query.isEmpty()){query="";filter();return false;}return true;}
        if(searchable&&key==KEY_BACKSPACE){if(!query.isEmpty()){query=query.substring(0,query.offsetByCodePoints(query.length(),-1));filter();}return false;}
        if(searchable&&key==KEY_DELETE){query="";filter();return false;}
        if(key==KEY_ENTER||key==KEY_KP_ENTER||(!searchable&&key==KEY_SPACE)){if(matches.isEmpty())return false;commit.accept(matches.get(focus));return true;}
        if(matches.isEmpty())return false;
        if(key==KEY_UP||(key==KEY_TAB&&shift))focus=Math.floorMod(focus-1,matches.size());
        if(key==KEY_DOWN||(key==KEY_TAB&&!shift))focus=(focus+1)%matches.size();
        if(key==KEY_HOME)focus=0;
        if(key==KEY_END)focus=matches.size()-1;
        revealFocus();if(navigationKey(key))narrate();return false;
    }
    public boolean navigationKey(int key){return key==KEY_UP||key==KEY_DOWN||key==KEY_HOME||key==KEY_END||key==KEY_TAB;}
    public void scroll(double amount){if(matches.isEmpty())return;start=Math.max(0,Math.min(Math.max(0,matches.size()-visible),start-(int)Math.signum(amount)));focus=Math.max(start,Math.min(start+visible-1,focus));}
    private void revealFocus(){if(focus<start)start=focus;if(focus>=start+visible)start=focus-visible+1;start=Math.clamp(start,0,Math.max(0,matches.size()-visible));}
    public void narrate(){net.minecraft.client.Minecraft.getInstance().getNarrator().saySystemNow(matches.isEmpty()?"No matching options":label.apply(matches.get(focus))+", option "+(focus+1)+" of "+matches.size());}
    public void render(GuiGraphics target,Font font,int mx,int my){
        boolean instant=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        double t=instant?1:Math.min(1,(System.nanoTime()-opened)/120_000_000.0);t=1-Math.pow(1-t,3);
        var g=new StudioGraphics(target,(float)t);g.pose().pushMatrix();
        try{
            float scale=(float)(.97+.03*t);g.pose().translate(x,y);g.pose().scale(scale,scale);
            StudioText.shadow(g,0,0,w,h,8,0x55000000);
            StudioText.rounded(g,0,0,w,h,7,0xFF20202B);StudioText.roundedOutline(g,0,0,w,h,7,0xFF514165);
            if(searchable){
                StudioText.rounded(g,PAD,PAD,w-2*PAD,24,5,StudioTheme.HEADER);StudioIcons.draw(g,"Search",12,11,12,StudioTheme.ACCENT);
                String prompt=query.isEmpty()?"Type to filter options...":query;
                StudioText.draw(g,font,StudioText.fit(font,prompt,w-43,false),30,10,query.isEmpty()?StudioTheme.FAINT:StudioTheme.TEXT,false);
            }
            if(matches.isEmpty()){StudioText.draw(g,font,"No matching options",12,rowsTop+7,StudioTheme.MUTED,false);return;}
            double filtering=instant||filteredAt==0?1:Math.min(1,(System.nanoTime()-filteredAt)/140_000_000.0);
            var content=new StudioGraphics(g,(float)(.72+.28*filtering));
            for(int i=0;i<visible&&start+i<matches.size();i++){
                int index=start+i,top=rowsTop+i*ROW;boolean hover=mx>=x+PAD&&mx<x+w-PAD&&my>=y+top&&my<y+top+ROW;
                boolean active=matches.get(index).equals(selected);
                if(hover||index==focus)StudioText.rounded(content,PAD,top,w-PAD*2,ROW-2,4,hover?StudioTheme.RAISED:StudioTheme.SELECTED);
                if(active)StudioIcons.draw(content,"Check",w-23,top+5,12,StudioTheme.ACCENT);
                String text=StudioText.fit(font,label.apply(matches.get(index)),w-42,true);int tx=12;
                if(matches.get(index).matches("#[0-9A-Fa-f]{6}")){StudioText.rounded(content,12,top+6,12,12,3,0xFF000000|Integer.parseInt(matches.get(index).substring(1),16));tx=31;}
                StudioText.draw(content,font,text,tx,top+7,active?StudioTheme.ACCENT:StudioTheme.TEXT,true);
            }
            if(matches.size()>visible){int track=h-rowsTop-6,thumb=Math.max(12,track*visible/matches.size()),pos=(track-thumb)*start/Math.max(1,matches.size()-visible);StudioText.rounded(g,w-4,rowsTop+pos,2,thumb,1,StudioTheme.ACCENT);}
        }finally{g.pose().popMatrix();}
    }
}
