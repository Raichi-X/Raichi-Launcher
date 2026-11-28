package in.raichi.client.ui;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.network.chat.Component;

/** Shared Raichi button treatment for every in-game client screen. */
public final class RaichiButton extends Button {
    public enum Variant { SURFACE, PRIMARY, NAV }

    private Variant variant;
    private boolean selected;
    private boolean navigationBackdrop=true;
    private boolean selectionMarker=true;
    private final StudioMotion.Tween hoverAnimation = new StudioMotion.Tween();
    private final StudioMotion.Tween focusAnimation = new StudioMotion.Tween();
    private final StudioMotion.Tween selectedAnimation = new StudioMotion.Tween();
    private boolean rendered;
    private java.util.function.Supplier<Boolean> toggleState;
    private boolean compactToggle;
    private final StudioMotion.Tween toggleAnimation = new StudioMotion.Tween();
    private String icon;
    private long pressedAt;
    private String settingTitle,settingDetail;
    private java.util.function.Supplier<String> settingValue;

    private RaichiButton(int x, int y, int width, int height, Component message,
                         OnPress onPress, Variant variant) {
        super(x, y, width, height, message, onPress, DEFAULT_NARRATION);
        this.variant = variant;
        setTooltipDelay(java.time.Duration.ofMillis(350));
    }

    public void setVariant(Variant variant) { this.variant = variant == null ? Variant.SURFACE : variant; }
    public void setSelected(boolean selected) { this.selected = selected;if(!rendered)selectedAnimation.jump(selected?1:0); }
    /** A parent may paint one sliding selection plate without duplicating this button's plate. */
    public void setNavigationBackdrop(boolean enabled){navigationBackdrop=enabled;}
    public void setSelectionMarker(boolean enabled){selectionMarker=enabled;}
    public void setIcon(String icon) { this.icon=icon; }
    public void setSetting(String title,String detail,java.util.function.Supplier<String> value){settingTitle=title;settingDetail=detail;settingValue=value;}
    public void setToggle(java.util.function.Supplier<Boolean> state) { toggleState=state; toggleAnimation.jump(state!=null&&Boolean.TRUE.equals(state.get())?1:0); }
    /** Keep the full accessible label while presenting only a generously sized switch. */
    public void setCompactToggle(boolean compact){compactToggle=compact;}
    @Override public void onPress(net.minecraft.client.input.InputWithModifiers input){pressedAt=System.nanoTime();super.onPress(input);}
    @Override public void updateWidgetNarration(net.minecraft.client.gui.narration.NarrationElementOutput output){
        if(toggleState==null){super.updateWidgetNarration(output);return;}
        output.add(net.minecraft.client.gui.narration.NarratedElementType.TITLE,getMessage().getString()+", "+(Boolean.TRUE.equals(toggleState.get())?"On":"Off"));
        output.add(net.minecraft.client.gui.narration.NarratedElementType.USAGE,"Press Enter or Space to toggle.");
    }

    @Override
    protected void renderWidget(GuiGraphics g, int mouseX, int mouseY, float partialTick) {
        if(isHovered())g.requestCursor(active?com.mojang.blaze3d.platform.cursor.CursorTypes.POINTING_HAND:com.mojang.blaze3d.platform.cursor.CursorTypes.NOT_ALLOWED);
        int x = getX(), y = getY(), w = getWidth(), h = getHeight();
        boolean hover = isHoveredOrFocused() && active;
        long now=System.nanoTime();
        boolean instant=in.raichi.client.RaichiClient.CONFIG.reducedMotion||in.raichi.client.RaichiClient.CONFIG.hudEffectsPerformanceMode;
        double a=hoverAnimation.sample(hover?1:0,now,StudioMotion.HOVER_NANOS,instant);
        double focus=focusAnimation.sample(isFocused()&&active?1:0,now,StudioMotion.FOCUS_NANOS,instant);
        double selection=selectedAnimation.sample(selected?1:0,now,StudioMotion.SELECTION_NANOS,instant);
        double toggle=toggleState==null?0:toggleAnimation.sample(Boolean.TRUE.equals(toggleState.get())?1:0,now,StudioMotion.TOGGLE_NANOS,instant);
        double press=active?StudioMotion.pressResponse(now,pressedAt,instant):0;
        rendered=true;
        if(compactToggle&&toggleState!=null){
            if(focus>.001)StudioText.roundedOutline(g,x,y,w,h,9,StudioTheme.alpha(StudioTheme.FOCUS,(int)Math.round(220*focus)));
            StudioGraphics.toggle(g,x+(w-34)/2,y+(h-18)/2,34,18,toggle,active);
            return;
        }
        int background = switch (variant) {
            case PRIMARY -> StudioTheme.blend(StudioTheme.PRIMARY,StudioTheme.PRIMARY_HOVER,a);
            case NAV -> StudioTheme.blend(StudioTheme.blend(StudioTheme.FIELD,StudioTheme.RAISED,a),StudioTheme.SELECTED,navigationBackdrop?selection:0);
            case SURFACE -> StudioTheme.blend(StudioTheme.blend(StudioTheme.PANEL,StudioTheme.RAISED,a),StudioTheme.SELECTED,selection);
        };
        background=StudioTheme.blend(background,variant==Variant.PRIMARY?0xFF6C42C7:StudioTheme.FIELD,press*.35);
        if(!active)background=StudioTheme.blend(background,StudioTheme.HEADER,.65);
        if ((variant == Variant.NAV && (!navigationBackdrop||selection<.001) && a<.001) || (settingTitle!=null&&selection<.001&&a<.001)) {
            // The navigation rail stays quiet until the player points to it.
        } else {
            if(settingTitle!=null)fillRounded(g,x,y,w,h,StudioTheme.opacity(background,.25+.3*a));
            else StudioGraphics.glassPanel(g,x,y,w,h,variant==Variant.NAV?9:7,background,false);
            if (variant != Variant.PRIMARY&&settingTitle==null&&!(variant==Variant.NAV&&!navigationBackdrop)){
                int border=StudioTheme.blend(StudioTheme.STROKE,StudioTheme.BORDER_HOVER,a);
                border=StudioTheme.blend(border,StudioTheme.ACCENT,selection*.7);
                StudioText.roundedOutline(g,x,y,w,h,variant==Variant.NAV?9:7,StudioTheme.alpha(StudioTheme.blend(border,StudioTheme.FOCUS,focus),(int)Math.round(80+125*Math.max(a,focus))));
            }
        }
        if(focus>.001)StudioText.roundedOutline(g,x-1,y-1,w+2,h+2,variant==Variant.NAV?10:8,StudioTheme.alpha(StudioTheme.FOCUS,(int)Math.round(190*focus)));
        if (selection>.001&&variant==Variant.NAV&&navigationBackdrop&&selectionMarker)
            StudioText.rounded(g,x+1,y+5,2,Math.max(1,h-10),1,StudioTheme.alpha(StudioTheme.ACCENT,(int)Math.round(255*selection)));

        int color = !active ? StudioTheme.DISABLED
            : variant == Variant.PRIMARY ? 0xFFFFFFFF
            : variant==Variant.NAV?StudioTheme.blend(StudioTheme.MUTED,StudioTheme.TEXT,Math.max(a,selection)):StudioTheme.TEXT;
        var font = Minecraft.getInstance().font;
        if(settingTitle!=null){
            // A settings page is a readable list of labels and values. Repeating
            // an icon in a nested tile on every row makes the controls harder to scan.
            int left=x+12, iconSpace=0;
            if(selection<.001)g.fill(x+12,y+h-1,x+w-12,y+h,StudioTheme.alpha(StudioTheme.STROKE,75));
            int reserve=toggleState!=null?58:settingValue!=null?Math.min(w/2,144):12;
            String title=StudioText.fit(font,settingTitle,w-24-iconSpace-reserve,true);
            int top=settingDetail==null?StudioText.centeredY(y,h):y+9;
            StudioText.draw(g,font,title,left+iconSpace,top,color,true);
            if(settingDetail!=null)StudioText.draw(g,font,StudioText.fit(font,settingDetail,w-24-iconSpace-reserve,false),left+iconSpace,y+27,StudioTheme.MUTED,false);
            if(toggleState!=null){
                int tx=x+w-46;
                StudioGraphics.toggle(g,tx,y+(h-18)/2,34,18,toggle,active);
            }else if(settingValue!=null){
                String value=StudioText.fit(font,settingValue.get(),Math.max(0,reserve-25),false);
                int vw=font.width(StudioText.component(value,false)),tx=x+w-vw-32;
                StudioText.draw(g,font,value,tx,StudioText.centeredY(y,h),active?StudioTheme.MUTED:StudioTheme.DISABLED,false);
                StudioText.draw(g,font,"›",x+w-20,StudioText.centeredY(y,h),StudioTheme.MUTED,true);
            }
            return;
        }
        String label = getMessage().getString();
        if(variant==Variant.NAV&&x<0&&icon!=null){
            int tileX=x+8,tileY=y+(h-30)/2;
            int tint=StudioIcons.accent(icon);
            StudioText.rounded(g,tileX,tileY,30,30,9,StudioTheme.alpha(tint,(int)(18+26*Math.max(a,selection))));
            StudioIcons.draw(g,icon,tileX+5,tileY+5,20,active?StudioTheme.blend(tint,StudioTheme.TEXT,Math.max(a,selection)*.25):StudioTheme.DISABLED);
            g.drawString(font,StudioText.navigation(label),x+46,y+(h-16)/2+1,color,false);
            return;
        }
        boolean bold=active;
        int reserve=toggleState!=null?55:icon!=null?38:16;
        // Compact screens retain native menu metrics. Studio controls use their
        // larger role only inside the normalized Studio canvas.
        boolean studio=Minecraft.getInstance().screen instanceof StudioScreen;
        var text=studio?StudioText.component(StudioText.fit(font,label,w-reserve,bold),bold)
            :NativeMenuText.fit(font,getMessage(),Math.max(0,w-reserve),bold);
        int ty=studio?StudioText.centeredY(y,h):y+(h-10)/2;
        if(toggleState!=null) {
            g.drawString(font,text,x+9,ty,color,false);
            int tx=x+w-35;
            StudioGraphics.toggle(g,tx,y+(h-14)/2,27,14,toggle,active);
        } else {
            int groupWidth=font.width(text)+(icon==null?0:20),left=variant==Variant.NAV&&icon!=null?x+10:x+(w-groupWidth)/2;
            if(icon!=null){StudioIcons.draw(g,icon,left,y+(h-14)/2,14,active?StudioTheme.blend(StudioTheme.MUTED,StudioTheme.ACCENT,Math.max(a,selection)):StudioTheme.DISABLED);left+=20;}
            g.drawString(font,text,left,ty,color,false);
        }
    }

    private static void fillRounded(GuiGraphics g,int x,int y,int w,int h,int color) { StudioText.rounded(g,x,y,w,h,6,color); }

    public static Builder create(Component message, OnPress onPress) { return new Builder(message, onPress); }

    public static final class Builder {
        private final Component message;
        private final OnPress onPress;
        private int x, y, width = 150, height = 20;
        private Variant variant;

        private Builder(Component message, OnPress onPress) {
            this.message = message;
            this.onPress = onPress;
        }

        public Builder bounds(int x, int y, int width, int height) {
            this.x = x; this.y = y; this.width = width; this.height = height;
            return this;
        }

        public Builder size(int width, int height) { this.width = width; this.height = height; return this; }
        public Builder width(int width) { this.width = width; return this; }
        public Builder variant(Variant variant) { this.variant = variant; return this; }

        public RaichiButton build() {
            Variant resolved = variant == null ? inferVariant(message) : variant;
            return new RaichiButton(x, y, width, height, message, onPress, resolved);
        }

        private static Variant inferVariant(Component message) {
            String text = message == null ? "" : message.getString().trim().toLowerCase(java.util.Locale.ROOT);
            return text.equals("done") || text.startsWith("apply") || text.startsWith("save")
                || text.startsWith("launch") || text.startsWith("play") || text.startsWith("retry")
                ? Variant.PRIMARY : Variant.SURFACE;
        }
    }
}
