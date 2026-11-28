package in.raichi.client.tools;

import net.minecraft.client.Minecraft;
import net.minecraft.core.registries.BuiltInRegistries;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class TargetDetails {
    private TargetDetails(){ }
    public static List<String> lines(Minecraft mc){
        if(mc.level==null||mc.player==null)return List.of();var result=new ArrayList<String>();
        if(mc.hitResult instanceof net.minecraft.world.phys.BlockHitResult hit&&hit.getType()==net.minecraft.world.phys.HitResult.Type.BLOCK){
            var state=mc.level.getBlockState(hit.getBlockPos());result.add("Looking at "+state.getBlock().getName().getString());result.add("ID "+BuiltInRegistries.BLOCK.getKey(state.getBlock()));
            result.add("Distance "+String.format(Locale.ROOT,"%.1f m",mc.player.getEyePosition().distanceTo(hit.getLocation())));
            result.add("Position "+hit.getBlockPos().getX()+" / "+hit.getBlockPos().getY()+" / "+hit.getBlockPos().getZ());
            state.getValues().entrySet().stream().sorted(java.util.Comparator.comparing(e->e.getKey().getName())).limit(5).forEach(e->result.add(e.getKey().getName()+" "+e.getValue()));
        }else if(mc.crosshairPickEntity!=null){var entity=mc.crosshairPickEntity;result.add("Looking at "+entity.getName().getString());result.add("ID "+BuiltInRegistries.ENTITY_TYPE.getKey(entity.getType()));result.add("Distance "+String.format(Locale.ROOT,"%.1f m",mc.player.distanceTo(entity)));if(entity instanceof net.minecraft.world.entity.LivingEntity living)result.add("Health "+String.format(Locale.ROOT,"%.1f / %.1f",living.getHealth(),living.getMaxHealth()));}
        return result;
    }
}
