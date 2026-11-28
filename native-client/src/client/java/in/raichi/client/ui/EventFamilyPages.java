package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import in.raichi.client.visual.SoundAppearance;
import in.raichi.client.tools.ItemTracker;
import java.util.*;
/** Each reference event/effect family has its own page and independent saved controls. */
final class EventFamilyPages {
    private static String hitboxGroup="PLAYERS";
    private static String soundId="minecraft:entity.player.levelup";
    private EventFamilyPages(){ }
    static int build(StudioSectionScreen s,String id,int y){
        var c=RaichiClient.CONFIG;var mc=s.client();
        switch(id){
            case "scrollable_tooltips"->{
                y=s.toggle("Hold Shift to scroll long tooltips",()->c.tooltipScrollShift,()->c.tooltipScrollShift=!c.tooltipScrollShift,y);
                y=s.toggle("Tooltip scroll indicator",()->c.tooltipScrollIndicator,()->c.tooltipScrollIndicator=!c.tooltipScrollIndicator,y);
                y=s.slider("Scroll distance",4,96,1,c.tooltipScrollSpeed,v->c.tooltipScrollSpeed=v,v->Math.round(v)+" px per wheel notch",y);
                y=s.button(()->"Restore tooltip scroll defaults",()->{c.tooltipScrollShift=true;c.tooltipScrollIndicator=true;c.tooltipScrollSpeed=18;s.rebuildPage("Tooltip controls restored");},y);
            }
            case "hitboxes"->{
                var groups=in.raichi.client.visual.HitboxAppearance.GROUPS;
                y=s.selector("Entity category",groups,()->hitboxGroup,value->{String text=value.toLowerCase(Locale.ROOT).replace('_',' ');return Character.toUpperCase(text.charAt(0))+text.substring(1);},v->{hitboxGroup=v;s.rebuildPage("");},y);
                var rule=in.raichi.client.visual.HitboxAppearance.edit(hitboxGroup);
                y=s.toggle("Show this category",()->rule.visible,()->rule.visible=!rule.visible,y);
                y=s.toggle("Only the entity under your crosshair",()->rule.onlyTarget,()->rule.onlyTarget=!rule.onlyTarget,y);
                y=s.toggle("Look direction vector",()->rule.lookVector,()->rule.lookVector=!rule.lookVector,y);
                y=s.toggle("Custom body outline color",()->rule.overrideColor,()->rule.overrideColor=!rule.overrideColor,y);
                y=s.globalColor("Body outline",()->rule.color,v->rule.color=v,y);
                y=s.toggle("Highlight current target",()->rule.targetColor,()->rule.targetColor=!rule.targetColor,y);
                y=s.globalColor("Target outline",()->rule.targetArgb,v->rule.targetArgb=v,y);
                y=s.toggle("Highlight recent damage",()->rule.damageColor,()->rule.damageColor=!rule.damageColor,y);
                y=s.globalColor("Damage outline",()->rule.damageArgb,v->rule.damageArgb=v,y);
                y=s.slider("Body line width",.5,4,.1,rule.lineWidth,v->rule.lineWidth=v,v->String.format(Locale.ROOT,"%.1f x native width",v),y);
                y=s.slider("Maximum distance",8,192,1,c.hitboxDistance,v->c.hitboxDistance=v,v->Math.round(v)+" blocks",y);
                y=s.button(()->"Reset this category",()->{c.hitboxRules.put(hitboxGroup,new in.raichi.client.visual.HitboxRule());s.rebuildPage("Hitbox category restored");},y);
            }
            case "mob_size"->{
                y=s.slider("Creature model size",.25,2.5,.05,c.mobScale,v->c.mobScale=v,v->Math.round(v*100)+"% of original renderer scale",y);
                y=s.toggle("Hostile creatures",()->c.mobScaleHostile,()->c.mobScaleHostile=!c.mobScaleHostile,y);
                y=s.toggle("Friendly and neutral creatures",()->c.mobScaleCreatures,()->c.mobScaleCreatures=!c.mobScaleCreatures,y);
                y=s.toggle("Your ridden mount",()->c.mobScaleRidden,()->c.mobScaleRidden=!c.mobScaleRidden,y);
                y=s.button(()->"Restore original creature size",()->{c.mobScale=1;s.rebuildPage("Creature size restored");},y);
            }
            case "sound_changer"->{
                var choices=new ArrayList<>(SoundAppearance.installedIds());for(String saved:c.soundRules.keySet())if(!choices.contains(saved))choices.add(saved);Collections.sort(choices);
                y=s.selector("Sound event",choices,()->soundId,v->v.replace("minecraft:",""),v->{soundId=v;s.rebuildPage("");},y);
                var rule=SoundAppearance.edit(soundId);
                if(rule==null){y=s.button(()->"128 sound overrides saved - reset one first",()->s.message("Choose an existing override or reset all overrides"),y);}
                else{
                    y=s.toggle("Mute this sound",()->rule.muted,()->{rule.muted=!rule.muted;SoundAppearance.store(soundId,rule);},y);
                    y=s.slider("Event volume",0,2,.01,rule.volume,v->{rule.volume=v;SoundAppearance.store(soundId,rule);},v->Math.round(v*100)+"% of original sound",y);
                    y=s.slider("Event pitch",.5,2,.01,rule.pitch,v->{rule.pitch=v;SoundAppearance.store(soundId,rule);},v->Math.round(v*100)+"% of original pitch",y);
                    y=s.button(()->"Reset this sound",()->{c.soundRules.remove(soundId);SoundAppearance.normalize(c);s.rebuildPage("Sound restored");},y);
                }
                y=s.button(()->"Minecraft sound categories",()->mc.setScreen(new net.minecraft.client.gui.screens.options.SoundOptionsScreen(s,mc.options)),y);
                y=s.button(()->"Reset every sound override",()->{c.soundRules.clear();SoundAppearance.normalize(c);s.rebuildPage("Sound overrides reset");},y);
            }
            case "item_tracker"->{
                y=s.toggle("Show pickups",()->c.itemTrackerPickups,()->c.itemTrackerPickups=!c.itemTrackerPickups,y);
                y=s.toggle("Show predicted drops",()->c.itemTrackerDrops,()->c.itemTrackerDrops=!c.itemTrackerDrops,y);
                y=s.toggle("Combine quick matching events",()->c.itemTrackerMerge,()->c.itemTrackerMerge=!c.itemTrackerMerge,y);
                y=s.slider("Visible entries",1,8,1,c.itemTrackerLimit,v->c.itemTrackerLimit=(int)v,v->(int)v+" entries",y);
                y=s.slider("Display duration",2,30,1,c.itemTrackerSeconds,v->c.itemTrackerSeconds=v,v->Math.round(v)+" seconds",y);
                y=s.button(()->"Position and appearance",()->mc.setScreen(new HudEditorScreen(s,id,"Properties")),y);
                y=s.button(()->"Clear observed history",()->{ItemTracker.clear();s.message("Item history cleared");},y);
            }
            case "damage_tint"->{
                y=s.slider("Health threshold",.1,1,.05,c.damageTintThreshold,v->c.damageTintThreshold=v,v->Math.round(v*100)+"% of maximum health",y);
                y=s.slider("Maximum tint opacity",0,.65,.01,c.damageTintOpacity,v->c.damageTintOpacity=v,v->Math.round(v*100)+"%",y);
                y=s.slider("Edge width",.05,.3,.01,c.damageTintWidth,v->c.damageTintWidth=v,v->Math.round(v*100)+"% of shorter screen side",y);
                y=s.globalColor("Low-health color",()->c.damageTintArgb,v->c.damageTintArgb=v,y);
                y=s.toggle("Include absorption health",()->c.damageTintAbsorption,()->c.damageTintAbsorption=!c.damageTintAbsorption,y);
            }
            case "totem_animation"->{
                y=s.toggle("Show native totem model",()->c.totemShowModel,()->c.totemShowModel=!c.totemShowModel,y);
                y=s.slider("Totem model size",.25,1.5,.05,c.totemAnimationScale,v->c.totemAnimationScale=v,v->Math.round(v*100)+"%",y);
                y=s.slider("Horizontal model offset",-2,2,.05,c.totemOffsetX,v->c.totemOffsetX=v,v->String.format(Locale.ROOT,"%.2f",v),y);
                y=s.slider("Vertical model offset",-2,2,.05,c.totemOffsetY,v->c.totemOffsetY=v,v->String.format(Locale.ROOT,"%.2f",v),y);
                y=s.toggle("Native rotation",()->c.totemAnimationRotate,()->c.totemAnimationRotate=!c.totemAnimationRotate,y);
                y=s.toggle("Native bobbing",()->c.totemAnimationBob,()->c.totemAnimationBob=!c.totemAnimationBob,y);
                y=s.button(()->"Restore native totem presentation",()->{c.totemShowModel=true;c.totemAnimationScale=1;c.totemOffsetX=0;c.totemOffsetY=0;c.totemAnimationRotate=true;c.totemAnimationBob=true;s.rebuildPage("Native totem presentation restored");},y);
            }
        }
        return y;
    }
}
