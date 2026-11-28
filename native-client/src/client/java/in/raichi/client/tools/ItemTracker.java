package in.raichi.client.tools;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.world.item.ItemStack;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.world.inventory.ClickType;
import java.util.*;
/** Bounded history of native pickup packets and locally predicted drop actions; no inventory polling. */
public final class ItemTracker {
    private record Entry(String id,String name,int amount,boolean pickup,long at) { }
    private static final ArrayDeque<Entry> entries=new ArrayDeque<>();
    private static java.lang.ref.WeakReference<Object> level=new java.lang.ref.WeakReference<>(null);
    private ItemTracker(){ }
    public static boolean enabled(){return RaichiClient.CONFIG!=null&&RaichiClient.effectiveEnabled("item_tracker");}
    private static void world(){var next=Minecraft.getInstance().level;if(next!=level.get()){entries.clear();level=new java.lang.ref.WeakReference<>(next);}}
    public static void clear(){entries.clear();level=new java.lang.ref.WeakReference<>(Minecraft.getInstance().level);}
    public static void observe(ItemStack stack,int amount,boolean pickup){
        var mc=Minecraft.getInstance();if(!enabled()||!mc.isSameThread()||mc.player==null||mc.level==null||stack.isEmpty()||amount<=0)return;
        var c=RaichiClient.CONFIG;if(pickup&&!c.itemTrackerPickups||!pickup&&!c.itemTrackerDrops)return;
        world();long now=System.nanoTime();String id=BuiltInRegistries.ITEM.getKey(stack.getItem()).toString();
        String name=stack.getHoverName().getString().replaceAll("[\\p{Cntrl}]","");if(name.length()>80)name=name.substring(0,80);
        var last=entries.peekFirst();int count=amount;
        if(c.itemTrackerMerge&&last!=null&&last.pickup()==pickup&&last.id().equals(id)&&last.name().equals(name)&&now-last.at()<750_000_000L){entries.removeFirst();count=(int)Math.min(Integer.MAX_VALUE,(long)count+last.amount());}
        entries.addFirst(new Entry(id,name,count,pickup,now));while(entries.size()>64)entries.removeLast();
    }
    public static List<String> lines(){
        world();long now=System.nanoTime(),ttl=(long)(RaichiClient.CONFIG.itemTrackerSeconds*1_000_000_000L);
        while(!entries.isEmpty()&&now-entries.peekLast().at()>ttl)entries.removeLast();
        List<String> result=new ArrayList<>();for(var entry:entries){if(result.size()>=RaichiClient.CONFIG.itemTrackerLimit)break;result.add((entry.pickup()?"+ ":"- ")+entry.amount()+" "+entry.name());}
        return result;
    }
    public static ItemStack captureDrop(net.minecraft.world.entity.player.Player player,int menuId,int slot,int button,ClickType type){
        if(!enabled()||player!=Minecraft.getInstance().player||player.containerMenu.containerId!=menuId)return ItemStack.EMPTY;
        var menu=player.containerMenu;
        if(type==ClickType.THROW&&slot>=0&&slot<menu.slots.size())return menu.slots.get(slot).getItem().copy();
        if(type==ClickType.PICKUP&&slot==-999)return menu.getCarried().copy();
        return ItemStack.EMPTY;
    }
    public static void finishDrop(ItemStack before,net.minecraft.world.entity.player.Player player,int slot){
        if(before.isEmpty())return;
        var menu=player.containerMenu;var after=slot==-999?menu.getCarried():slot>=0&&slot<menu.slots.size()?menu.slots.get(slot).getItem():ItemStack.EMPTY;
        int remaining=ItemStack.isSameItemSameComponents(before,after)?after.getCount():0;
        observe(before,before.getCount()-remaining,false);
    }
}
