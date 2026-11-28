package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.core.component.DataComponents;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.enchantment.ItemEnchantments;
import java.util.*;
/** Bounded native item/enchantment data. No sprite substitution or tooltip changes. */
public final class EnchantmentLabels {
    private EnchantmentLabels(){}
    private static long drawn;
    public static String label(ItemStack stack){var values=stack.getOrDefault(DataComponents.ENCHANTMENTS,ItemEnchantments.EMPTY);if(values.isEmpty())values=stack.getOrDefault(DataComponents.STORED_ENCHANTMENTS,ItemEnchantments.EMPTY);
        var names=new TreeMap<String,Integer>();for(var entry:values.entrySet()){var key=entry.getKey().unwrapKey();if(key.isPresent())names.put(key.get().identifier().getPath(),entry.getIntValue());}
        var result=new ArrayList<String>();for(var entry:names.entrySet()){String id=entry.getKey();String shortName=id.equals("sharpness")?"S":id.equals("protection")?"P":id.equals("unbreaking")?"U":id.equals("mending")?"M":id.equals("efficiency")?"E":id.substring(0,1).toUpperCase(Locale.ROOT);result.add(shortName+entry.getValue());if(result.size()>=RaichiClient.CONFIG.enchantmentLabelLimit)break;}return String.join(" ",result);
    }
    public static void draw(GuiGraphics g,ItemStack stack,int x,int y){if(!RaichiClient.presentationEnabled("enchantment_labels")||stack.isEmpty())return;String label=label(stack);if(label.isEmpty())return;var mc=Minecraft.getInstance();float size=(float)RaichiClient.CONFIG.enchantmentLabelScale;
        g.pose().pushMatrix();try{g.pose().translate(x,y-1);g.pose().scale(size,size);g.drawString(mc.font,label,0,0,RaichiClient.CONFIG.enchantmentLabelArgb,true);drawn++;}finally{g.pose().popMatrix();}
    }
    public static long drawn(){return drawn;}
}
