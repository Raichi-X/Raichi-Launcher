package in.raichi.client.tools;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.ItemStack;
import java.util.*;
/** Passive wear sampling and a deliberate single native hotbar/armor swap. Never changes flight physics. */
public final class ElytraTools {
    private static Object level;private static ItemStack before=ItemStack.EMPTY;private static int damage,wear,ticks;private static long swaps;
    private ElytraTools(){}
    public static void tick(Minecraft mc){if(level!=mc.level){level=mc.level;reset();}
        if(mc.player==null||!RaichiClient.effectiveEnabled("elytra_tools")){reset();return;}
        var chest=mc.player.getItemBySlot(EquipmentSlot.CHEST);
        if(!chest.is(Items.ELYTRA)){reset();return;}
        if(before.isEmpty()||!ItemStack.isSameItemSameComponents(before,chest)&&chest.getDamageValue()<damage){before=chest.copy();damage=chest.getDamageValue();wear=ticks=0;}
        int observed=chest.getDamageValue();if(observed>damage&&mc.player.isFallFlying())wear+=observed-damage;
        if(mc.player.isFallFlying())ticks++;damage=observed;
    }
    private static void reset(){before=ItemStack.EMPTY;damage=wear=ticks=0;}
    public static List<String> lines(Minecraft mc){if(mc.player==null)return List.of();var chest=mc.player.getItemBySlot(EquipmentSlot.CHEST);if(!chest.is(Items.ELYTRA)||!chest.isDamageableItem())return List.of();
        int remaining=chest.getMaxDamage()-chest.getDamageValue();var lines=new ArrayList<String>();lines.add("Elytra "+remaining+" / "+chest.getMaxDamage()+" · "+Math.round(remaining*100.0/chest.getMaxDamage())+"%");
        if(RaichiClient.CONFIG.elytraWearEstimate)lines.add(wear>0&&ticks>=20?"Observed wear estimate ~"+Math.round(remaining*ticks/(wear*20.0))+" s":"Wear estimate · observing gliding use");return List.copyOf(lines);
    }
    public static boolean eligible(ItemStack stack){return stack.is(Items.ELYTRA)||stack.get(net.minecraft.core.component.DataComponents.EQUIPPABLE)!=null&&stack.get(net.minecraft.core.component.DataComponents.EQUIPPABLE).slot()==EquipmentSlot.CHEST;}
    public static String swap(int slot){var mc=Minecraft.getInstance();
        if(mc.player==null||mc.gameMode==null||mc.player.isSpectator()||mc.player.isFallFlying()||mc.player.containerMenu!=mc.player.inventoryMenu||!mc.player.containerMenu.getCarried().isEmpty())return "Close containers, finish gliding and clear the carried cursor item first";
        if(slot<0||slot>8||!eligible(mc.player.getInventory().getItem(slot)))return "Choose a hotbar slot holding an Elytra or chestplate";
        mc.gameMode.handleInventoryMouseClick(mc.player.inventoryMenu.containerId,6,slot,ClickType.SWAP,mc.player);swaps++;return "Native equipment swap requested; the server applies its normal slot rules";
    }
    public static int observedWear(){return wear;}
    public static int glidingTicks(){return ticks;}
    public static long requestedSwaps(){return swaps;}
}
