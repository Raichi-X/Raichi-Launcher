package in.raichi.client.visual;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import java.util.*;

/** Attributed client observations only. Hurt animation alone never invents damage or a kill. */
public final class AttackFeedback {
    private record Observation(String name,float damage,long at){}
    private static final class Pending {final LivingEntity entity;final float before;final long attack;long attributed=-1;boolean sampled,killed;Pending(LivingEntity e,long tick){entity=e;before=e.getHealth();attack=tick;}}
    private static final Map<Integer,Pending> pending=new LinkedHashMap<>();
    private static final Deque<Observation> observed=new ArrayDeque<>();
    private static Object level;private static long tick,sounds;private static String lastSound="";
    public static final List<String> SOUNDS=List.of("minecraft:entity.experience_orb.pickup","minecraft:block.note_block.bell","minecraft:block.note_block.pling","minecraft:entity.player.levelup");
    private AttackFeedback(){}
    private static boolean enabled(){return RaichiClient.effectiveEnabled("damage_feedback")||RaichiClient.effectiveEnabled("kill_sound");}
    private static void sync(Minecraft mc){if(level!=mc.level){pending.clear();observed.clear();level=mc.level;tick=0;}}
    public static void attack(Player player,Entity target){var mc=Minecraft.getInstance();sync(mc);
        if(!enabled()||player!=mc.player||!(target instanceof LivingEntity living)||!living.isAlive()||!Float.isFinite(living.getHealth()))return;
        if(!RaichiClient.CONFIG.attackFeedbackMobs&&!(living instanceof Player))return;
        pending.put(living.getId(),new Pending(living,tick));while(pending.size()>16)pending.remove(pending.keySet().iterator().next());
    }
    public static void damaged(int entityId,int causeId){var mc=Minecraft.getInstance();sync(mc);var value=pending.get(entityId);if(value==null||mc.player==null)return;
        if(causeId!=mc.player.getId()||tick-value.attack>40){pending.remove(entityId);return;}value.attributed=tick;
    }
    public static void death(Entity entity){var value=entity==null?null:pending.get(entity.getId());
        if(value==null||value.killed||value.attributed<0||tick-value.attributed>40||value.entity.getHealth()>0)return;
        value.killed=true;if(RaichiClient.effectiveEnabled("kill_sound"))play(false);
    }
    public static void tick(Minecraft mc){sync(mc);tick++;if(!enabled()||mc.player==null){pending.clear();observed.clear();return;}
        pending.entrySet().removeIf(entry->{var value=entry.getValue();
            if(tick-value.attack>40||value.entity.isRemoved())return true;
            if(!value.sampled&&value.attributed>=0&&tick-value.attributed<=20){float after=value.entity.getHealth();
                if(Float.isFinite(after)&&after>=0&&after<value.before){value.sampled=true;
                    if(RaichiClient.effectiveEnabled("damage_feedback")){String name=value.entity.getName().getString();if(RaichiClient.CONFIG.streamerMode&&value.entity instanceof Player)name="Player";
                        observed.addFirst(new Observation(name,Math.min(value.before,value.before-after),tick));while(observed.size()>4)observed.removeLast();}
                }
            }return false;
        });
        observed.removeIf(value->tick-value.at>RaichiClient.CONFIG.attackFeedbackSeconds*20);
    }
    public static List<String> lines(){var result=new ArrayList<String>();for(var value:observed)result.add("Observed damage "+String.format(Locale.ROOT,"%.1f",value.damage)+(RaichiClient.CONFIG.attackFeedbackNames?" · "+value.name:""));return List.copyOf(result);}
    public static boolean play(boolean preview){var c=RaichiClient.CONFIG;var key=ResourceLocation.tryParse(c.killSoundId);if(key==null)return false;
        var event=BuiltInRegistries.SOUND_EVENT.getOptional(key);if(event.isEmpty())return false;
        Minecraft.getInstance().getSoundManager().play(SimpleSoundInstance.forUI(event.get(),1,(float)c.killSoundVolume));sounds++;lastSound=key.toString();return true;
    }
    public static long playedSounds(){return sounds;}
    public static String lastSound(){return lastSound;}
}
