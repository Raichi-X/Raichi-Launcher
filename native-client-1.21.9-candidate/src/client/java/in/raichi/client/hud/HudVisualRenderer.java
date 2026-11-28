package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig.HudPlacement;
import in.raichi.client.ui.StudioText;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;

/** Structured equipment/effect/compass content inside the ordinary independent HUD card. */
public final class HudVisualRenderer {
    public record Size(int width,int height) { }
    private static final EquipmentSlot[] SLOTS={EquipmentSlot.HEAD,EquipmentSlot.CHEST,EquipmentSlot.LEGS,EquipmentSlot.FEET};
    private static final List<MobEffectInstance> SAMPLE_EFFECTS=List.of(new MobEffectInstance(MobEffects.SPEED,840,1),new MobEffectInstance(MobEffects.REGENERATION,340));
    private static final List<ItemStack> SAMPLE_ARMOR=List.of(new ItemStack(Items.DIAMOND_HELMET),new ItemStack(Items.DIAMOND_CHESTPLATE),new ItemStack(Items.DIAMOND_LEGGINGS),new ItemStack(Items.DIAMOND_BOOTS));
    private static Object effectOwner;private static long effectsAt;private static List<MobEffectInstance> cachedEffects=List.of();
    private HudVisualRenderer() { }
    public static boolean structured(String id){return switch(id){
        case "armor"->true;
        case "potions","minimap","ground_trace","jump_timing","team_view"->true;
        case "direction"->RaichiClient.CONFIG.directionDisplay.equals("STRIP");
        case "scoreboard","bossbar","titles","tab","audio_subtitles"->true;
        default->false;
    };}
    public static List<ItemStack> armor(Minecraft mc,boolean sample){
        if(!sample&&mc.player==null)return List.of();
        var c=RaichiClient.CONFIG;var result=new java.util.ArrayList<ItemStack>();
        boolean[] enabled={c.armorHelmet,c.armorChest,c.armorLeggings,c.armorBoots};
        for(int i=0;i<SLOTS.length;i++)if(enabled[i]){var stack=sample?SAMPLE_ARMOR.get(i):mc.player.getItemBySlot(SLOTS[i]);if(c.armorShowEmpty||!stack.isEmpty())result.add(stack);}
        if(c.armorMainHand){var stack=sample?new ItemStack(Items.DIAMOND_SWORD):mc.player.getMainHandItem();if(c.armorShowEmpty||!stack.isEmpty())result.add(stack);}
        if(c.armorOffHand){var stack=sample?new ItemStack(Items.TOTEM_OF_UNDYING):mc.player.getOffhandItem();if(c.armorShowEmpty||!stack.isEmpty())result.add(stack);}
        return result;
    }
    public static List<MobEffectInstance> effects(Minecraft mc,boolean sample){
        if(sample)return sortedEffects(SAMPLE_EFFECTS);
        if(mc.player==null){effectOwner=null;cachedEffects=List.of();return List.of();}
        long now=System.nanoTime();
        if(effectOwner!=mc.player||now-effectsAt>250_000_000L){
            effectOwner=mc.player;effectsAt=now;
            cachedEffects=sortedEffects(mc.player.getActiveEffects());
        }
        // Effect instances keep their live remaining duration between cache refreshes.
        return cachedEffects;
    }
    private static List<MobEffectInstance> sortedEffects(java.util.Collection<MobEffectInstance> effects){
        var c=RaichiClient.CONFIG;
        java.util.Comparator<MobEffectInstance> name=java.util.Comparator.comparing(e->e.getEffect().value().getDisplayName().getString());
        java.util.Comparator<MobEffectInstance> order=switch(c.potionSort){case "DURATION"->java.util.Comparator.comparingInt((MobEffectInstance e)->e.isInfiniteDuration()?Integer.MAX_VALUE:e.getDuration()).thenComparing(name);case "CATEGORY"->java.util.Comparator.comparingInt((MobEffectInstance e)->e.getEffect().value().getCategory().ordinal()).thenComparing(name);default->name;};
        return effects.stream().filter(e->switch(e.getEffect().value().getCategory()){case BENEFICIAL->c.potionBeneficial;case HARMFUL->c.potionHarmful;case NEUTRAL->c.potionNeutral;}).sorted(order).limit(c.potionLimit).toList();
    }
    public static String effectName(MobEffectInstance effect){
        var c=RaichiClient.CONFIG;return (c.potionNames?effect.getEffect().value().getDisplayName().getString():"")+(c.potionLevels?HudValues.effectLevel(effect.getAmplifier()):"");
    }
    public static String effectTimer(MobEffectInstance effect){
        return effect.isInfiniteDuration()?"∞":RaichiClient.CONFIG.potionTimerFormat.equals("SECONDS")?(int)Math.ceil(effect.getDuration()/20.0)+" s":HudValues.duration(effect.getDuration());
    }
    public static int protection(ItemStack stack){
        var enchants=stack.getOrDefault(net.minecraft.core.component.DataComponents.ENCHANTMENTS,net.minecraft.world.item.enchantment.ItemEnchantments.EMPTY);
        for(var entry:enchants.entrySet())if(entry.getKey().is(net.minecraft.world.item.enchantment.Enchantments.PROTECTION))return entry.getIntValue();
        return 0;
    }
    private static int width(String value,HudPlacement p,boolean label){return (int)Math.ceil(Minecraft.getInstance().font.width(component(value,p,label))*HudAppearance.textSize(p));}
    private static int textHeight(HudPlacement p){return (int)Math.ceil(9*HudAppearance.textSize(p));}
    /** Item models, native effect sprites, text and their spacing share one scale. */
    private static HudPlacement naturalContent(HudPlacement source){
        var content=source.copy();content.padding=0;content.textSize=1;return content;
    }
    private static Size scaledContent(HudPlacement p,int width,int height){
        return new Size(HudContentLayout.scaledExtent(width,HudAppearance.textSize(p))+p.padding*2,
            HudContentLayout.scaledExtent(height,HudAppearance.textSize(p))+p.padding*2);
    }
    private static String armorNumber(ItemStack stack){
        if(stack.isEmpty())return "";
        var c=RaichiClient.CONFIG;
        return stack.isDamageableItem()?(c.armorPercent?HudValues.durability(stack.getMaxDamage(),stack.getDamageValue())+"%":String.valueOf(Math.max(0,stack.getMaxDamage()-stack.getDamageValue()))):c.armorItemCounts?String.valueOf(stack.getCount()):"";
    }
    private static HudContentLayout.ArmorGrid armorLayout(HudPlacement p,List<ItemStack> items){
        boolean vertical=RaichiClient.CONFIG.armorOrientation.equals("VERTICAL");int number=0,name=0;
        boolean protections=RaichiClient.CONFIG.armorProtection&&items.stream().anyMatch(s->protection(s)>0);
        for(var stack:items)number=Math.max(number,width(armorNumber(stack),p,false));
        if(protections)for(var stack:items){
            if(vertical)name=Math.max(name,width("P "+protection(stack),p,true));
            else number=Math.max(number,width("P "+protection(stack),p,true));
        }
        // ITEMS is the explicit armor representation. A shared decorative-icon
        // preference must not silently replace equipment models with text.
        return HudContentLayout.armor(vertical,items.size(),number,name,textHeight(p),true,protections);
    }
    private static HudContentLayout.EffectRows effectLayout(HudPlacement p,List<MobEffectInstance> effects){
        int name=0,timer=0;
        for(var effect:effects){name=Math.max(name,width(effectName(effect),p,false));if(RaichiClient.CONFIG.potionTimers)timer=Math.max(timer,width(effectTimer(effect),p,true));}
        return HudContentLayout.effects(name,timer,textHeight(p),RaichiClient.CONFIG.potionIcons,effects.size());
    }
    private static Size nativeSampleSize(String id,HudPlacement p){
        var font=Minecraft.getInstance().font;var lines=WidgetPresentation.sample(id);int width=24;
        for(int i=0;i<lines.size();i++){
            var columns=sampleColumns(id,lines.get(i));
            int measured=font.width(component(columns[0],p,false));
            if(columns.length>1)measured+=12+font.width(component(columns[1],p,true));
            width=Math.max(width,measured);
        }
        return switch(id){
            case "bossbar"->new Size(Math.max(182,width),19);
            case "titles"->new Size(Math.max(font.width(component(lines.get(0),p,false))*4,font.width(component(lines.get(1),p,false))*2),68);
            case "scoreboard"->new Size(width+4,Math.max(1,lines.size())*9+1);
            case "tab"->new Size(Math.max(156,width+16),Math.max(1,lines.size())*11+2);
            default->new Size(width+8,Math.max(1,lines.size())*11);
        };
    }
    private static String[] sampleColumns(String id,String line){return id.equals("scoreboard")?line.split(" ",2):id.equals("tab")||id.equals("audio_subtitles")?line.split("\\s{2,}",2):new String[]{line};}
    public static Size size(String id,HudPlacement p,boolean sample){
        var mc=Minecraft.getInstance();int pad=p.padding*2;
        double textSize=HudAppearance.textSize(p);int textHeight=(int)Math.ceil(9*textSize);
        Size measured=switch(id){
            case "team_view"->scaledContent(p,230,TeamViewRenderer.height(sample));
            case "jump_timing"->scaledContent(p,190,28);
            case "ground_trace"->scaledContent(p,180,72);
            case "minimap"->new Size(RaichiClient.CONFIG.minimapSize+pad,RaichiClient.CONFIG.minimapSize+pad);
            case "scoreboard","audio_subtitles","tab","bossbar","titles"->{var natural=nativeSampleSize(id,p);yield new Size((int)Math.ceil(natural.width()*textSize)+pad,(int)Math.ceil(natural.height()*textSize)+pad);}
            case "armor"->{
                var layout=armorLayout(naturalContent(p),armor(mc,sample));yield scaledContent(p,layout.width(),layout.height());
            }
            case "potions"->{
                var layout=effectLayout(naturalContent(p),effects(mc,sample));yield scaledContent(p,layout.width(),layout.height());
            }
            case "direction"->scaledContent(p,184,40);
            default->new Size(184+pad,22+textHeight*2+pad);
        };
        return !sample&&NativeHudPresentation.nativeWidget(id)&&NativeLivePreview.available(id)?NativeHudPresentation.editorSize(id,p,measured):measured;
    }
    public static boolean hasContent(String id,boolean sample){
        if(sample)return true;var mc=Minecraft.getInstance();
        return switch(id){case "armor"->!armor(mc,false).isEmpty();case "potions"->!effects(mc,false).isEmpty();case "jump_timing"->!in.raichi.client.training.MovementTraining.lines(id).isEmpty();case "ground_trace"->mc.player!=null&&RaichiClient.effectiveEnabled("movement_training");default->mc.player!=null;};
    }
    public static void draw(GuiGraphics g,String id,HudPlacement p,Size size,boolean sample,Function<String,Component> style){
        switch(id){
            case "team_view"->TeamViewRenderer.draw(g,p,sample,style);
            case "jump_timing"->in.raichi.client.training.TrainingGraph.feedback(g,p,sample,style);
            case "ground_trace"->in.raichi.client.training.TrainingGraph.draw(g,p,sample,style);
            case "minimap"->in.raichi.client.tools.SurfaceMinimap.draw(g,p.padding,p.padding,RaichiClient.CONFIG.minimapSize,sample);
            case "scoreboard","bossbar","titles","tab","audio_subtitles"->{if(sample||!NativeLivePreview.draw(g,id))drawNativeSample(g,id,p,size);}
            default->{
                var content=naturalContent(p);float scale=(float)HudAppearance.textSize(p);
                g.pose().pushMatrix();
                try{
                    g.pose().translate(p.padding,p.padding);g.pose().scale(scale,scale);
                    switch(id){case "armor"->drawArmor(g,content,sample,style);case "potions"->drawEffects(g,content,size,sample);default->drawCompass(g,content,sample);}
                }finally{g.pose().popMatrix();}
            }
        }
    }
    private static void drawNativeSample(GuiGraphics g,String id,HudPlacement p,Size size){
        g.pose().pushMatrix();try{g.pose().translate(p.padding,p.padding);g.pose().scale((float)HudAppearance.textSize(p),(float)HudAppearance.textSize(p));drawNativeContent(g,id,p,size);}finally{g.pose().popMatrix();}
    }
    private static void drawNativeContent(GuiGraphics g,String id,HudPlacement p,Size size){
        var mc=Minecraft.getInstance();var lines=WidgetPresentation.sample(id);int x=0,y=0,center=(int)Math.round((size.width()-p.padding*2)/HudAppearance.textSize(p)/2);
        if(id.equals("tab")||id.equals("audio_subtitles")||id.equals("scoreboard")){
            int lineHeight=id.equals("scoreboard")?9:11;
            for(int i=0;i<lines.size();i++){
                if(i==0&&!id.equals("audio_subtitles")){
                    var heading=component(lines.get(i),p,false);text(g,heading,center-mc.font.width(heading)/2f,0,p.textArgb,1,p);continue;
                }
                var columns=sampleColumns(id,lines.get(i));int rowY=i*lineHeight+(id.equals("scoreboard")?1:0);
                text(g,component(columns[0],p,false),0,rowY,p.labelArgb,1,p);
                if(columns.length>1){var value=component(columns[1],p,true);text(g,value,center*2-mc.font.width(value),rowY,p.textArgb,1,p);}
            }
            return;
        }
        if(id.equals("bossbar")){
            var name=component(lines.getFirst(),p,false);text(g,name,center-mc.font.width(name)/2f,y,p.textArgb,1,p);
            var background=ResourceLocation.withDefaultNamespace("boss_bar/purple_background");var progress=ResourceLocation.withDefaultNamespace("boss_bar/purple_progress");
            x=center-91;g.blitSprite(RenderPipelines.GUI_TEXTURED,background,x,y+10,182,5);
            g.enableScissor(x,y+10,x+127,y+15);try{g.blitSprite(RenderPipelines.GUI_TEXTURED,progress,x,y+10,182,5);}finally{g.disableScissor();}
            return;
        }
        if(id.equals("titles")){
            var title=component(lines.get(0),p,false);var subtitle=component(lines.get(1),p,false);
            text(g,title,center-mc.font.width(title)*2f,y,p.textArgb,4,p);text(g,subtitle,center-mc.font.width(subtitle),y+50,p.textArgb,2,p);return;
        }
        for(int i=0;i<lines.size();i++){var line=component(lines.get(i),p,false);text(g,line,i==0?center-mc.font.width(line)/2f:x,y+i*9,p.textArgb,1,p);}
    }
    private static void drawArmor(GuiGraphics g,HudPlacement p,boolean sample,Function<String,Component> style){
        var mc=Minecraft.getInstance();var values=armor(mc,sample);boolean vertical=RaichiClient.CONFIG.armorOrientation.equals("VERTICAL");
        double textSize=HudAppearance.textSize(p);var layout=armorLayout(p,values);int textHeight=textHeight(p);
        for(int i=0;i<values.size();i++){
            var stack=values.get(i);int x=p.padding+(vertical?0:i*(layout.cellWidth()+6)),y=p.padding+(vertical?i*layout.rowHeight():0);
            // Empty equipment slots stay empty, as in Minecraft. Never substitute
            // a client-drawn armor glyph for an actual item model.
            if(stack.isEmpty())continue;
            {
                int itemX=x+(layout.cellWidth()-16)/2;
                int itemY=y;
                g.renderItem(stack,itemX,itemY);
                NativeItemDecorations.draw(g,mc.font,stack,itemX,itemY,
                    RaichiClient.CONFIG.armorBars,RaichiClient.CONFIG.armorItemCounts);
            }
            boolean damageable=stack.isDamageableItem();int pct=damageable?HudValues.durability(stack.getMaxDamage(),stack.getDamageValue()):100;
            String number=armorNumber(stack);var numberText=component(number,p,false);
            int color=damageable&&pct<20?0xFFE6B46A:p.textArgb;
            float textX=x+(layout.cellWidth()-width(number,p,false))/2f;
            text(g,numberText,textX,y+21,color,textSize,p);
            if(RaichiClient.CONFIG.armorProtection){int level=protection(stack);if(level>0){String label="P "+level;float labelX=x+(layout.cellWidth()-width(label,p,true))/2f;text(g,component(label,p,true),labelX,y+21+textHeight+4,p.labelArgb,textSize,p);}}
        }
    }
    private static void drawEffects(GuiGraphics g,HudPlacement p,Size size,boolean sample){
        var mc=Minecraft.getInstance();var values=effects(mc,sample);double scale=HudAppearance.textSize(p);var layout=effectLayout(p,values);
        for(int i=0;i<values.size();i++){
            var e=values.get(i);int y=p.padding+i*layout.rowHeight(),x=p.padding;
            if(RaichiClient.CONFIG.potionIcons){
                // Use exactly the sprite and 18px geometry used by Gui.renderEffects.
                // The native lookup also owns missing/modded effect resolution and
                // respects the player's active resource packs. No tint, crop or mask.
                g.blitSprite(RenderPipelines.GUI_TEXTURED,Gui.getMobEffectSprite(e.getEffect()),
                    x,y+(layout.rowHeight()-18)/2,18,18);
            }
            String name=effectName(e);
            String fitted=fit(name,p,(int)(layout.nameWidth()/scale));
            int color=RaichiClient.CONFIG.potionEffectColor?0xFF000000|e.getEffect().value().getColor():p.textArgb;
            int textY=y+(layout.rowHeight()-textHeight(p))/2;
            if(!name.isBlank())text(g,component(fitted,p,false),x+layout.iconColumn(),textY,color,scale,p);
            int timerColor=!e.isInfiniteDuration()&&e.getDuration()<=RaichiClient.CONFIG.potionWarningSeconds*20?0xFFE6B46A:p.labelArgb;
            if(RaichiClient.CONFIG.potionTimers){String timer=effectTimer(e);text(g,component(timer,p,true),x+layout.width()-width(timer,p,true),textY,timerColor,scale,p);}
        }
    }
    private static void drawCompass(GuiGraphics g,HudPlacement p,boolean sample){
        var mc=Minecraft.getInstance();double heading=sample?0:mc.player==null?0:((mc.player.getYRot()+180)%360+360)%360;
        int left=p.padding,center=left+92,top=p.padding;double scale=HudAppearance.textSize(p);int labelY=top+16;
        for(int a=(int)Math.floor(heading/15)*15-90;a<=heading+90;a+=15){
            int x=center+(int)Math.round((a-heading)*.92);if(x<left+7||x>left+177)continue;
            boolean major=Math.floorMod(a,45)==0;int opacity=alpha(p.labelArgb,p.textOpacity*(.3+.6*(1-Math.abs(x-center)/92.0)));
            g.fill(x,top+7,x+1,top+(major?13:10),opacity);
            if(major){String[] names={"N","NE","E","SE","S","SW","W","NW"};var label=component(names[Math.floorMod(a/45,8)],p,false);
                int labelWidth=(int)Math.ceil(mc.font.width(label)*scale);float labelX=Math.max(left,Math.min(left+184-labelWidth,x-labelWidth/2f));
                text(g,label,labelX,labelY,Math.abs(x-center)<18?p.textArgb:p.labelArgb,scale,p);}
        }
        g.fill(center-3,top,center+4,top+1,alpha(p.textArgb,p.textOpacity));g.fill(center-2,top+1,center+3,top+2,alpha(p.textArgb,p.textOpacity));g.fill(center-1,top+2,center+2,top+3,alpha(p.textArgb,p.textOpacity));
        var value=component(String.format(Locale.ROOT,"%.0f°",heading),p,true);text(g,value,center-(float)(mc.font.width(value)*scale)/2,labelY+textHeight(p)+6,p.labelArgb,scale,p);
    }
    private static Component component(String text,HudPlacement p,boolean label){
        var result=Component.literal(text);
        if(HudAppearance.outline(p))return result.withStyle(s->s.withFont(new net.minecraft.network.chat.FontDescription.Resource(ResourceLocation.fromNamespaceAndPath("raichi",HudAppearance.font(p,label)))));
        return result.withStyle(s->s.withBold(label?p.labelBold:p.bold));
    }
    private static String fit(String text,HudPlacement p,int width){
        var font=Minecraft.getInstance().font;if(font.width(component(text,p,false))<=width)return text;
        while(text.length()>1&&font.width(component(text+"…",p,false))>width)text=text.substring(0,text.offsetByCodePoints(text.length(),-1));
        return text+"…";
    }
    private static void text(GuiGraphics g,Component text,float x,float y,int color,double scale,HudPlacement p){
        g.pose().pushMatrix();try{g.pose().translate(x,y);g.pose().scale((float)scale,(float)scale);g.drawString(Minecraft.getInstance().font,text,0,0,alpha(color,p.textOpacity),p.shadow);}finally{g.pose().popMatrix();}
    }
    private static int alpha(int color,double opacity){return ((int)Math.round(255*Math.max(0,Math.min(1,opacity)))<<24)|(color&0xFFFFFF);}
}
