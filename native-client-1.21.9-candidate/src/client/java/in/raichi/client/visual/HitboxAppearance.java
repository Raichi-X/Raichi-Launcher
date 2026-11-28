package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import net.minecraft.client.Minecraft;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.ExperienceOrb;
import net.minecraft.world.entity.monster.Enemy;
import net.minecraft.world.entity.projectile.Projectile;
import net.minecraft.world.phys.EntityHitResult;
import java.util.*;
/** Constant-time per-entity rule selection, used only by the native F3+B renderer. */
public final class HitboxAppearance {
    public static final List<String> GROUPS=List.of("PLAYERS","HOSTILE","CREATURES","ITEMS","ARROWS","FIREWORKS","WITHER_SKULLS","SNOWBALLS","FIREBALLS","PROJECTILES","EXPERIENCE","ITEM_FRAMES","OTHER");
    private HitboxAppearance(){ }
    public static void normalize(ClientConfig c){
        if(c.hitboxRules==null)c.hitboxRules=new LinkedHashMap<>();
        c.hitboxRules.keySet().removeIf(key->key==null||!GROUPS.contains(key));
        for(String key:GROUPS){var value=c.hitboxRules.computeIfAbsent(key,k->new HitboxRule());value.normalize();}
        c.hitboxDistance=Double.isFinite(c.hitboxDistance)?Math.clamp(c.hitboxDistance,8,192):64;
    }
    public static HitboxRule edit(String group){return RaichiClient.CONFIG.hitboxRules.get(group);}
    private static String group(Entity entity){
        if(entity instanceof Player)return "PLAYERS";
        if(entity instanceof ItemEntity)return "ITEMS";
        if(entity instanceof ExperienceOrb)return "EXPERIENCE";
        var id=BuiltInRegistries.ENTITY_TYPE.getKey(entity.getType());
        if(id!=null&&id.getNamespace().equals("minecraft")){
            String specialized=switch(id.getPath()){
                case "arrow","spectral_arrow"->"ARROWS";case "firework_rocket"->"FIREWORKS";case "wither_skull"->"WITHER_SKULLS";
                case "snowball"->"SNOWBALLS";case "fireball","small_fireball","dragon_fireball"->"FIREBALLS";
                case "item_frame","glow_item_frame"->"ITEM_FRAMES";default->null;};
            if(specialized!=null)return specialized;
        }
        if(entity instanceof Mob)return entity instanceof Enemy?"HOSTILE":"CREATURES";
        if(entity instanceof Projectile)return "PROJECTILES";
        return "OTHER";
    }
    private static HitboxRule rule(Entity entity){return edit(group(entity));}
    private static boolean target(Entity entity){return Minecraft.getInstance().hitResult instanceof EntityHitResult hit&&hit.getEntity()==entity;}
    private static boolean visible(Entity entity,HitboxRule rule){
        var camera=Minecraft.getInstance().getCameraEntity();double distance=RaichiClient.CONFIG.hitboxDistance;
        return rule!=null&&rule.visible&&(camera==null||camera.distanceToSqr(entity)<=distance*distance)&&(!rule.onlyTarget||target(entity));
    }
    private static int color(Entity entity,HitboxRule rule,int original){
        if(!rule.overrideColor)return original;
        if(rule.damageColor&&entity instanceof LivingEntity living&&living.hurtTime>0)return rule.damageArgb;
        if(rule.targetColor&&target(entity))return rule.targetArgb;
        return rule.color;
    }
    public record LegacyStyle(boolean visible,Integer bodyColor,double width,boolean lookVector) { }
    public static LegacyStyle legacyStyle(Entity entity){
        var rule=rule(entity);
        if(!visible(entity,rule))return new LegacyStyle(false,null,1,false);
        return new LegacyStyle(true,rule.overrideColor?color(entity,rule,-1):null,rule.lineWidth,rule.lookVector);
    }
}
