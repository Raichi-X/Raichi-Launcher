package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.alchemy.PotionContents;
import net.minecraft.core.component.DataComponents;
import net.minecraft.world.effect.MobEffects;
import java.util.*;

/** Bounded client telemetry. Passive packet observations never cancel the original handler. */
public final class ClientHudTelemetry {
    private record Pop(String name,int count){}
    private Object level;
    private final Map<UUID,Pop> pops=new LinkedHashMap<>();
    private int target=-1,pendingTarget=-1,combo,longestCombo;
    private double pendingReach,reach;
    private long pendingAt,lastHit,inventoryAt;
    private Map<String,Integer> counts=Map.of();
    private List<String> cooldowns=List.of();
    private List<String> trackedSource=List.of();private Map<net.minecraft.resources.ResourceLocation,String> trackedKeys=Map.of();
    private static final List<String> INVENTORY_WIDGETS=List.of("arrow_count","pearl_count","totem_inventory_count","golden_apple_count","enchanted_apple_count","healing_potion_count","soup_count","item_counter","potion_counter","cooldowns");
    private long packsAt;private List<String> packs=List.of();
    public void resetTotems(){pops.clear();}
    public void resetLongestCombo(){longestCombo=combo;}
    private void sync(Minecraft mc){
        if(level!=mc.level){level=mc.level;pops.clear();target=pendingTarget=-1;combo=longestCombo=0;reach=0;pendingAt=lastHit=inventoryAt=packsAt=0;counts=Map.of();cooldowns=List.of();}
    }
    public void tick(Minecraft mc){
        sync(mc);boolean enabled=RaichiClient.effectiveEnabled("totem_counter");
        if(!enabled)pops.clear();
        if(mc.player==null)return;
        if(System.nanoTime()-lastHit>RaichiClient.CONFIG.comboTimeoutSeconds*1e9)combo=0;
        boolean inventory=false;for(String id:INVENTORY_WIDGETS)if(RaichiClient.effectiveEnabled(id)){inventory=true;break;}
        long now=System.nanoTime();if(inventory&&now-inventoryAt>=250_000_000L){inventoryAt=now;scanInventory(mc);}
    }
    public void attack(Player player,Entity victim){
        var mc=Minecraft.getInstance();sync(mc);
        if(player!=mc.player||!RaichiClient.effectiveEnabled("reach")&&!RaichiClient.effectiveEnabled("combo"))return;
        if(!RaichiClient.CONFIG.combatIncludeMobs&&!(victim instanceof Player))return;
        pendingTarget=victim.getId();pendingAt=System.nanoTime();
        var eye=player.getEyePosition();
        pendingReach=mc.hitResult instanceof net.minecraft.world.phys.EntityHitResult hit&&hit.getEntity()==victim?eye.distanceTo(hit.getLocation()):Math.sqrt(victim.getBoundingBox().distanceToSqr(eye));
    }
    public void damaged(int victimId,int causeId){
        var mc=Minecraft.getInstance();sync(mc);if(mc.player==null)return;
        if(victimId==mc.player.getId()){combo=0;target=-1;return;}
        long now=System.nanoTime();
        if(causeId!=mc.player.getId()||victimId!=pendingTarget||now-pendingAt>2_000_000_000L)return;
        if(RaichiClient.effectiveEnabled("reach"))reach=Math.max(0,Math.min(64,pendingReach));
        if(RaichiClient.effectiveEnabled("combo")){if(target!=victimId||now-lastHit>RaichiClient.CONFIG.comboTimeoutSeconds*1e9)combo=0;combo++;longestCombo=Math.max(longestCombo,combo);target=victimId;lastHit=now;}
        pendingTarget=-1;
    }
    public void totem(Entity entity){
        var mc=Minecraft.getInstance();sync(mc);
        if(!RaichiClient.effectiveEnabled("totem_counter")||!(entity instanceof Player player))return;
        UUID id=player.getUUID();var previous=pops.get(id);pops.put(id,new Pop(player.getName().getString(),previous==null?1:previous.count()+1));
        while(pops.size()>32)pops.remove(pops.keySet().iterator().next());
    }
    private void scanInventory(Minecraft mc){
        var next=new LinkedHashMap<String,Integer>();var cooldown=new LinkedHashMap<String,String>();
        if(!trackedSource.equals(RaichiClient.CONFIG.trackedItemIds)){trackedSource=List.copyOf(RaichiClient.CONFIG.trackedItemIds);var keys=new LinkedHashMap<net.minecraft.resources.ResourceLocation,String>();for(String tracked:trackedSource){var key=net.minecraft.resources.ResourceLocation.tryParse(tracked);if(key!=null)keys.put(key,tracked);}trackedKeys=Map.copyOf(keys);}
        for(int i=0;i<mc.player.getInventory().getContainerSize();i++){
            ItemStack stack=mc.player.getInventory().getItem(i);if(stack.isEmpty())continue;
            String id=stack.is(Items.ARROW)||stack.is(Items.SPECTRAL_ARROW)||stack.is(Items.TIPPED_ARROW)?"Arrows":stack.is(Items.ENDER_PEARL)?"Pearls":stack.is(Items.TOTEM_OF_UNDYING)?"Totems":stack.is(Items.GOLDEN_APPLE)?"Golden apples":stack.is(Items.ENCHANTED_GOLDEN_APPLE)?"Enchanted apples":null;
            if(id!=null)next.merge(id,stack.getCount(),Integer::sum);
            var tracked=trackedKeys.get(net.minecraft.core.registries.BuiltInRegistries.ITEM.getKey(stack.getItem()));if(tracked!=null)next.merge("custom:"+tracked,stack.getCount(),Integer::sum);
            boolean healing=false;
            for(var effect:stack.getOrDefault(DataComponents.POTION_CONTENTS,PotionContents.EMPTY).getAllEffects())if(effect.getEffect().equals(MobEffects.INSTANT_HEALTH)){healing=true;break;}
            if(healing)next.merge("Healing potions",stack.getCount(),Integer::sum);
            if(stack.is(Items.MUSHROOM_STEW)||stack.is(Items.RABBIT_STEW)||stack.is(Items.BEETROOT_SOUP)||stack.is(Items.SUSPICIOUS_STEW))next.merge("Soups",stack.getCount(),Integer::sum);
            if(RaichiClient.effectiveEnabled("cooldowns")){
                float left=mc.player.getCooldowns().getCooldownPercent(stack,0);
                if(left>0)cooldown.put(mc.player.getCooldowns().getCooldownGroup(stack).toString(),stack.getHoverName().getString()+" "+Math.round(left*100)+"%");
            }
        }
        counts=Map.copyOf(next);cooldowns=List.copyOf(cooldown.values());
    }
    public List<String> lines(String id,Minecraft mc){
        if(mc.player==null||mc.level==null)return List.of();var c=RaichiClient.CONFIG;
        return switch(id){
            case "elytra_tools"->in.raichi.client.tools.ElytraTools.lines(mc);
            case "damage_feedback"->in.raichi.client.visual.AttackFeedback.lines();
            case "stopwatch"->ClientTimers.lines();
            case "reach"->List.of("Reach "+String.format(Locale.ROOT,"%.2f m",reach));
            case "combo"->c.comboShowLongest?List.of("Combo "+combo,"Longest combo "+longestCombo):List.of("Combo "+combo);
            case "totem_counter"->{var result=new ArrayList<String>();pops.forEach((uuid,p)->result.add("Totem uses "+(uuid.equals(mc.player.getUUID())?"You":c.streamerMode?"Player":p.name())+" · "+p.count()));yield result.isEmpty()?List.of("Totem uses 0"):List.copyOf(result);}
            case "arrow_count"->c.counterHideZero&&counts.getOrDefault("Arrows",0)==0?List.of():List.of("Arrows "+counts.getOrDefault("Arrows",0));
            case "pearl_count"->c.counterHideZero&&counts.getOrDefault("Pearls",0)==0?List.of():List.of("Pearls "+counts.getOrDefault("Pearls",0));
            case "totem_inventory_count"->c.counterHideZero&&counts.getOrDefault("Totems",0)==0?List.of():List.of("Totems "+counts.getOrDefault("Totems",0));
            case "golden_apple_count"->c.counterHideZero&&counts.getOrDefault("Golden apples",0)==0?List.of():List.of("Golden apples "+counts.getOrDefault("Golden apples",0));
            case "enchanted_apple_count"->c.counterHideZero&&counts.getOrDefault("Enchanted apples",0)==0?List.of():List.of("Enchanted apples "+counts.getOrDefault("Enchanted apples",0));
            case "healing_potion_count"->c.counterHideZero&&counts.getOrDefault("Healing potions",0)==0?List.of():List.of("Healing potions "+counts.getOrDefault("Healing potions",0));
            case "soup_count"->c.counterHideZero&&counts.getOrDefault("Soups",0)==0?List.of():List.of("Soups "+counts.getOrDefault("Soups",0));
            case "item_counter"->{var result=new ArrayList<String>();if(c.counterArrows)addCount(result,"Arrows",c.counterHideZero);if(c.counterPearls)addCount(result,"Pearls",c.counterHideZero);if(c.counterTotems)addCount(result,"Totems",c.counterHideZero);if(c.counterGoldenApples)addCount(result,"Golden apples",c.counterHideZero);if(c.counterEnchantedApples)addCount(result,"Enchanted apples",c.counterHideZero);for(String tracked:c.trackedItemIds){int count=counts.getOrDefault("custom:"+tracked,0);if(c.counterHideZero&&count==0)continue;var item=net.minecraft.core.registries.BuiltInRegistries.ITEM.getOptional(net.minecraft.resources.ResourceLocation.parse(tracked));if(item.isPresent())result.add(item.get().getName().getString()+" "+count);}yield List.copyOf(result);}
            case "potion_counter"->{var result=new ArrayList<String>();addCount(result,"Healing potions",c.counterHideZero);addCount(result,"Soups",c.counterHideZero);yield List.copyOf(result);}
            case "cooldowns"->cooldowns;
            case "attack_cooldown"->List.of("Attack ready "+Math.round(mc.player.getAttackStrengthScale(0)*100)+"%");
            case "health"->List.of("Health "+String.format(Locale.ROOT,"%.1f / %.1f",mc.player.getHealth(),mc.player.getMaxHealth()));
            case "hunger"->List.of("Hunger "+mc.player.getFoodData().getFoodLevel()+" / 20");
            case "saturation"->List.of("Saturation "+String.format(Locale.ROOT,"%.1f",mc.player.getFoodData().getSaturationLevel()));
            case "world_day"->List.of("World day "+(Math.floorDiv(mc.level.getDayTime(),24000)+1));
            case "game_time"->{long time=Math.floorMod(mc.level.getDayTime()+6000,24000);yield List.of(String.format(Locale.ROOT,"Game time %02d:%02d",time/1000,time%1000*60/1000));}
            case "pack_display"->packLines(mc);
            case "target_info"->{
                if(RaichiClient.CONFIG.targetDetails)yield in.raichi.client.tools.TargetDetails.lines(mc);
                if(mc.hitResult instanceof net.minecraft.world.phys.BlockHitResult hit&&hit.getType()==net.minecraft.world.phys.HitResult.Type.BLOCK){var state=mc.level.getBlockState(hit.getBlockPos());yield List.of("Looking at "+state.getBlock().getName().getString());}
                if(mc.crosshairPickEntity instanceof net.minecraft.world.entity.LivingEntity living)yield List.of("Looking at "+living.getName().getString(),"Health "+String.format(Locale.ROOT,"%.1f / %.1f",living.getHealth(),living.getMaxHealth()));
                yield List.of();
            }
            case "horse_stats"->{if(!(mc.player.getVehicle() instanceof net.minecraft.world.entity.animal.horse.AbstractHorse horse))yield List.of();yield List.of("Mount "+horse.getName().getString(),"Health "+String.format(Locale.ROOT,"%.1f / %.1f",horse.getHealth(),horse.getMaxHealth()),"Speed "+String.format(Locale.ROOT,"%.2f",horse.getAttributeValue(net.minecraft.world.entity.ai.attributes.Attributes.MOVEMENT_SPEED)),"Jump strength "+String.format(Locale.ROOT,"%.2f",horse.getAttributeValue(net.minecraft.world.entity.ai.attributes.Attributes.JUMP_STRENGTH)));}
            default->List.of();
        };
    }
    private void addCount(List<String> lines,String label,boolean hideZero){int count=counts.getOrDefault(label,0);if(!hideZero||count>0)lines.add(label+" "+count);}
    private List<String> packLines(Minecraft mc){long now=System.nanoTime();if(now-packsAt>1_000_000_000L){packsAt=now;packs=mc.getResourcePackRepository().getSelectedPacks().stream().filter(pack->!pack.getId().equals("vanilla")&&!pack.getId().equals("fabric")).map(pack->"Resource pack "+pack.getTitle().getString()).limit(8).toList();if(packs.isEmpty())packs=List.of("Resource pack Default");}return packs;}
}
