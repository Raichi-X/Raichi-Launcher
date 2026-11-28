package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.narration.NarrationElementOutput;
import net.minecraft.client.gui.narration.NarratedElementType;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;
import java.util.function.BooleanSupplier;

/** One semantic card: Enter opens its settings, Space changes its separate switch. */
final class StudioFeatureCard extends Button {
    private final String title,description,icon;
    private final BooleanSupplier selected,enabled;
    private final Runnable toggle;
    private int clipTop=Integer.MIN_VALUE,clipBottom=Integer.MAX_VALUE;
    private final StudioMotion.Tween hover=new StudioMotion.Tween(),selection=new StudioMotion.Tween(),state=new StudioMotion.Tween();
    StudioFeatureCard(int x,int y,int width,int height,String title,String description,String icon,
                      Runnable open,BooleanSupplier selected,BooleanSupplier enabled,Runnable toggle){
        super(x,y,width,height,Component.literal(title),b->open.run(),DEFAULT_NARRATION);
        this.title=title;this.description=description;this.icon=icon;
        this.selected=selected;this.enabled=enabled;this.toggle=toggle;
        selection.jump(selected!=null&&selected.getAsBoolean()?1:0);
        state.jump(enabled!=null&&enabled.getAsBoolean()?1:0);
        setTooltip(net.minecraft.client.gui.components.Tooltip.create(StudioText.tooltip(title+" · "+description+(toggle==null?"":" · Enter: settings. Space: toggle."))));
        setTooltipDelay(java.time.Duration.ofMillis(550));
    }
    StudioFeatureCard clipTo(int top,int bottom){clipTop=top;clipBottom=bottom;return this;}
    private boolean toggleHit(double x,double y){return toggle!=null&&x>=getRight()-44&&x<getRight()-8&&y>=getBottom()-31&&y<getBottom()-7;}
    @Override public boolean mouseClicked(MouseButtonEvent e,boolean twice){
        if(e.y()<clipTop||e.y()>=clipBottom)return false;
        if(active&&visible&&e.button()==0&&toggleHit(e.x(),e.y())){toggle.run();playDownSound(Minecraft.getInstance().getSoundManager());return true;}
        return super.mouseClicked(e,twice);
    }
    @Override public boolean keyPressed(KeyEvent e){
        if(active&&isFocused()&&toggle!=null&&e.key()==org.lwjgl.glfw.GLFW.GLFW_KEY_SPACE){toggle.run();playDownSound(Minecraft.getInstance().getSoundManager());return true;}
        return super.keyPressed(e);
    }
    @Override protected void renderWidget(GuiGraphics g,int mx,int my,float dt){
        if(isHovered())g.requestCursor(active?com.mojang.blaze3d.platform.cursor.CursorTypes.POINTING_HAND:com.mojang.blaze3d.platform.cursor.CursorTypes.NOT_ALLOWED);
        long now=System.nanoTime();boolean instant=RaichiClient.CONFIG.reducedMotion||RaichiClient.CONFIG.hudEffectsPerformanceMode;
        double h=hover.sample(isHoveredOrFocused()&&active?1:0,now,140_000_000L,instant);
        double s=selection.sample(selected!=null&&selected.getAsBoolean()?1:0,now,180_000_000L,instant);
        double t=state.sample(enabled!=null&&enabled.getAsBoolean()?1:0,now,140_000_000L,instant);
        // Keep labels on their exact pixel baseline during hover; the former
        // rounded one-pixel lift jumped halfway through an otherwise eased fade.
        int x=getX(),y=getY(),w=getWidth(),height=getHeight();
        int color=StudioTheme.blend(StudioTheme.blend(StudioTheme.PANEL,StudioTheme.RAISED,h),StudioTheme.SELECTED,s*.65);
        StudioGraphics.glassPanel(g,x,y,w,height,9,color,h>.01||s>.01);
        StudioGraphics.selectionHalo(g,x,y,w,height,9,s);
        if(isFocused())StudioText.roundedOutline(g,x-1,y-1,w+2,height+2,10,StudioTheme.FOCUS);
        var font=Minecraft.getInstance().font;
        int iconColor=StudioIcons.accent(icon);
        if(height>=124&&toggle==null){
            int tile=36,tx=x+18,ty=y+18;
            StudioText.rounded(g,tx,ty,tile,tile,10,StudioTheme.alpha(iconColor,(int)(24+16*h)));
            StudioIcons.draw(g,icon,tx+7,ty+7,22,StudioTheme.blend(iconColor,StudioTheme.TEXT,h*.25));
            int labelX=x+68,reserve=enabled==null?24:30;
            StudioText.sectionHeading(g,font,StudioText.fitNavigation(font,title,w-68-reserve),labelX,y+25);
            if(enabled!=null){
                boolean on=enabled.getAsBoolean();
                StudioText.shape(g,"circle",x+w-26,y+29,6,6,on?StudioTheme.ACCENT:StudioTheme.FAINT);
            }
            StudioText.paragraph(g,font,description,x+18,y+72,w-52,2,19,StudioTheme.MUTED);
            StudioIcons.draw(g,"Properties",x+w-34,y+height-32,16,StudioTheme.blend(StudioTheme.FAINT,StudioTheme.ACCENT,h));
            return;
        }
        int tile=32,tx=x+12,ty=y+14;
        StudioText.rounded(g,tx,ty,tile,tile,8,StudioTheme.alpha(iconColor,(int)(22+20*Math.max(h,s))));
        StudioText.roundedOutline(g,tx,ty,tile,tile,8,StudioTheme.alpha(StudioTheme.STROKE,45));
        if(icon.equals("armor")){
            var player=Minecraft.getInstance().player;
            var item=player==null?net.minecraft.world.item.ItemStack.EMPTY:player.getItemBySlot(net.minecraft.world.entity.EquipmentSlot.CHEST);
            if(item.isEmpty())item=new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.DIAMOND_CHESTPLATE);
            g.renderItem(item,tx+8,ty+8);
        }else if(icon.equals("potions")){
            var player=Minecraft.getInstance().player;
            var effect=player!=null&&!player.getActiveEffects().isEmpty()?player.getActiveEffects().iterator().next().getEffect():net.minecraft.world.effect.MobEffects.SPEED;
            g.blitSprite(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED,net.minecraft.client.gui.Gui.getMobEffectSprite(effect),tx+7,ty+7,18,18);
        }else StudioIcons.draw(g,icon,tx+7,ty+7,18,StudioTheme.blend(iconColor,StudioTheme.TEXT,Math.max(h,s)*.25));
        int textX=x+54,available=w-84-(enabled!=null&&toggle==null?12:0);
        StudioText.draw(g,font,StudioText.fit(font,title,available,true),textX,y+14,StudioTheme.TEXT,true);
        StudioText.paragraph(g,font,description,textX,y+35,available-(toggle==null?0:26),2,15,StudioTheme.MUTED);
        if(toggle!=null)StudioGraphics.toggle(g,x+w-42,y+height-27,30,16,t,active);
        else{
            if(enabled!=null)StudioText.shape(g,"circle",x+w-41,y+height/2-2,5,5,enabled.getAsBoolean()?StudioTheme.ACCENT:StudioTheme.FAINT);
            StudioText.draw(g,font,"›",x+w-22,y+height/2-7,StudioTheme.blend(StudioTheme.FAINT,StudioTheme.ACCENT,h),true);
        }
    }
    @Override public void updateWidgetNarration(NarrationElementOutput output){
        output.add(NarratedElementType.TITLE,title+(enabled==null?"":enabled.getAsBoolean()?", On":", Off"));
        output.add(NarratedElementType.USAGE,toggle==null?"Enter opens settings.":"Enter opens settings. Space toggles this widget.");
    }
}
