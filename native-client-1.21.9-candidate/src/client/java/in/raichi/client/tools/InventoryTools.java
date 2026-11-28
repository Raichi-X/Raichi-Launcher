package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.inventory.ClickType;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;
import java.util.Set;
import java.util.stream.Collectors;

/** Explicit slot locks and drop protection; no automated item moves. */
public final class InventoryTools {
    public static String query="";
    private static String cachedLocks="";
    private static Set<Integer> cached=Set.of();
    private InventoryTools(){ }
    public static Set<Integer> locks(){String value=RaichiClient.CONFIG.inventoryLockedSlots;if(!value.equals(cachedLocks)){cachedLocks=value;cached=java.util.Arrays.stream(value.split(",")).map(String::strip).filter(s->s.matches("\\d{1,2}")).map(Integer::parseInt).filter(i->i<36).collect(Collectors.toUnmodifiableSet());}return cached;}
    public static boolean locked(Slot slot){var mc=Minecraft.getInstance();return slot!=null&&mc.player!=null&&slot.container==mc.player.getInventory()&&locks().contains(slot.getContainerSlot());}
    public static boolean matches(ItemStack item){return !item.isEmpty()&&(query.isBlank()||item.getHoverName().getString().toLowerCase(java.util.Locale.ROOT).contains(query.toLowerCase(java.util.Locale.ROOT))||net.minecraft.core.registries.BuiltInRegistries.ITEM.getKey(item.getItem()).toString().contains(query.toLowerCase(java.util.Locale.ROOT)));}
    public static void toggle(Slot slot){
        if(slot==null||Minecraft.getInstance().player==null||slot.container!=Minecraft.getInstance().player.getInventory()||slot.getContainerSlot()>=36)return;
        var set=new java.util.HashSet<>(locks());int index=slot.getContainerSlot();if(!set.remove(index))set.add(index);
        RaichiClient.CONFIG.inventoryLockedSlots=set.stream().sorted().map(Object::toString).collect(Collectors.joining(","));RaichiClient.CONFIG.save();
    }
    public static boolean protectDrop(ItemStack item){
        if(item.isEmpty()||!RaichiClient.effectiveEnabled("inventory_tools")||!RaichiClient.CONFIG.inventoryDropGuard)return false;
        String id=net.minecraft.core.registries.BuiltInRegistries.ITEM.getKey(item.getItem()).toString();
        return java.util.Arrays.stream(RaichiClient.CONFIG.inventoryProtectedItems.split(",",32)).anyMatch(value->value.strip().equals(id));
    }
    private static String cachedSwap="";
    private static java.util.Map<Integer,Integer> swapTargets=java.util.Map.of();
    public static int swapTarget(Slot slot,ClickType type,int original){
        var mc=Minecraft.getInstance();if(type!=ClickType.SWAP||original<0||original>8||slot==null||mc.player==null||slot.container!=mc.player.getInventory()||!RaichiClient.effectiveEnabled("inventory_tools"))return original;
        String text=RaichiClient.CONFIG.inventorySwapBindings;
        if(!text.equals(cachedSwap)){cachedSwap=text;var map=new java.util.HashMap<Integer,Integer>();for(String pair:text.split(",",37)){String[] parts=pair.strip().split("=",2);if(parts.length!=2||!parts[0].matches("\\d{1,2}")||!parts[1].matches("[0-8]"))continue;int slotId=Integer.parseInt(parts[0]);if(slotId<36)map.put(slotId,Integer.parseInt(parts[1]));}swapTargets=java.util.Map.copyOf(map);}
        return swapTargets.getOrDefault(slot.getContainerSlot(),original);
    }
    public static boolean blocked(Slot slot,ClickType type){
        if(!RaichiClient.effectiveEnabled("inventory_tools"))return false;
        if(locked(slot))return true;
        if(type==ClickType.THROW&&slot!=null&&protectDrop(slot.getItem()))return true;
        var mc=Minecraft.getInstance();
        if(slot==null&&mc.player!=null&&protectDrop(mc.player.containerMenu.getCarried()))return true;
        // Double-click collects from many slots; guard matching locked stacks.
        if(type==ClickType.PICKUP_ALL&&mc.player!=null){var carried=mc.player.containerMenu.getCarried();return mc.player.containerMenu.slots.stream().anyMatch(s->locked(s)&&ItemStack.isSameItemSameComponents(s.getItem(),carried));}
        return false;
    }
    public static void notice(String message){var mc=Minecraft.getInstance();if(mc.gui!=null)mc.gui.setOverlayMessage(Component(message),false);}
    private static net.minecraft.network.chat.Component Component(String text){return net.minecraft.network.chat.Component.literal(text);}
}
