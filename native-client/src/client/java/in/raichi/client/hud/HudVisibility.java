package in.raichi.client.hud;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import java.util.List;

/** Per-widget rules affect only Raichi-owned output. The editor always shows its layout. */
public final class HudVisibility {
    public static final List<String> MODES=List.of(
        "ALWAYS", "GAMEPLAY", "IN_MENU", "MOVING", "STATIONARY", "ON_GROUND",
        "JUMPING", "FALLING", "AIRBORNE", "SPRINTING", "CROUCHING", "GLIDING",
        "FLYING", "SWIMMING", "IN_WATER", "CLIMBING", "RIDING", "RECORDING",
        "LOW_HEALTH", "HAS_EFFECT", "HOLDING_ITEM", "HAS_TARGET", "CHAT_OPEN");
    private HudVisibility(){ }

    public static String label(String mode){
        if(mode==null)return "Always";
        return switch(mode){
            case "ALWAYS"->"Always";
            case "GAMEPLAY"->"In gameplay";
            case "IN_MENU"->"In menus";
            case "ON_GROUND"->"On ground";
            case "FALLING"->"Falling · "+Math.round(RaichiClient.CONFIG.fallingThresholdBlocks)+" blocks";
            case "AIRBORNE"->"Airborne · external lift";
            case "IN_WATER"->"In water";
            case "LOW_HEALTH"->"Low health · 50% or less";
            case "HAS_EFFECT"->"When an effect is active";
            case "HOLDING_ITEM"->"When holding an item";
            case "HAS_TARGET"->"When targeting a block or entity";
            case "CHAT_OPEN"->"When chat is open";
            default->titleCase(mode);
        };
    }
    private static String titleCase(String value){
        String lower=value.toLowerCase(java.util.Locale.ROOT).replace('_',' ');
        StringBuilder label=new StringBuilder(lower.length());boolean capitalize=true;
        for(int i=0;i<lower.length();i++){
            char c=lower.charAt(i);
            label.append(capitalize?Character.toUpperCase(c):c);
            capitalize=Character.isWhitespace(c);
        }
        return label.toString();
    }

    public static boolean visible(String id){
        var mc=Minecraft.getInstance();
        var placement=RaichiClient.CONFIG.placement(id);
        String mode=placement.visibilityMode;
        if(mode==null||mode.equals("ALWAYS"))return true;
        var player=mc.player;
        return switch(mode){
            case "GAMEPLAY"->mc.screen==null;
            case "IN_MENU"->mc.screen!=null;
            case "MOVING"->player!=null&&player.getDeltaMovement().horizontalDistanceSqr()>.0001;
            case "STATIONARY"->player!=null&&player.getDeltaMovement().horizontalDistanceSqr()<=.0001;
            case "ON_GROUND"->player!=null&&player.onGround();
            case "JUMPING"->player!=null&&RaichiClient.MOTION.normalJump();
            case "FALLING"->player!=null&&!player.onGround()
                &&player.fallDistance>=RaichiClient.CONFIG.fallingThresholdBlocks
                &&RaichiClient.MOTION.vertical()<=.01;
            // Ordinary jumps are intentionally excluded from AIRBORNE.
            case "AIRBORNE"->player!=null&&!RaichiClient.MOTION.normalJump()
                &&(RaichiClient.MOTION.externallyAirborne()||player.isFallFlying()||player.getAbilities().flying);
            case "SPRINTING"->player!=null&&player.isSprinting();
            case "CROUCHING"->player!=null&&player.isCrouching();
            case "GLIDING"->player!=null&&player.isFallFlying();
            case "FLYING"->player!=null&&player.getAbilities().flying;
            case "SWIMMING"->player!=null&&player.isSwimming();
            case "IN_WATER"->player!=null&&player.isInWater();
            case "CLIMBING"->player!=null&&player.onClimbable();
            case "RIDING"->player!=null&&player.isPassenger();
            case "RECORDING"->in.raichi.client.creator.RecordingBridge.recording();
            case "LOW_HEALTH"->player!=null&&player.getHealth()>0&&player.getHealth()<=player.getMaxHealth()*.5f;
            case "HAS_EFFECT"->player!=null&&!player.getActiveEffects().isEmpty();
            case "HOLDING_ITEM"->player!=null&&!player.getMainHandItem().isEmpty();
            case "HAS_TARGET"->mc.hitResult!=null&&mc.hitResult.getType()!=net.minecraft.world.phys.HitResult.Type.MISS;
            case "CHAT_OPEN"->mc.screen instanceof net.minecraft.client.gui.screens.ChatScreen;
            default->true;
        };
    }
}
