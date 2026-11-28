package in.raichi.client.visual;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.core.registries.BuiltInRegistries;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
/** Compose only inside the original first-person item's pose scope. No item replacement. */
public final class HeldItemAppearance {
    private HeldItemAppearance(){ }
    public static ItemViewStyle style(ItemStack stack,ItemDisplayContext context){
        if(!RaichiClient.effectiveEnabled("held_items")||stack.isEmpty()||(context!=ItemDisplayContext.FIRST_PERSON_LEFT_HAND&&context!=ItemDisplayContext.FIRST_PERSON_RIGHT_HAND))return null;
        var c=RaichiClient.CONFIG;var style=c.heldItemOverrides.getOrDefault(BuiltInRegistries.ITEM.getKey(stack.getItem()).toString(),c.heldItemStyle);
        return style!=null&&(context==ItemDisplayContext.FIRST_PERSON_LEFT_HAND?style.left:style.right)?style:null;
    }
    public static void transform(PoseStack pose,ItemViewStyle style,boolean left){
        pose.translate((left?-1:1)*style.x,style.y,style.z);pose.scale((float)style.scale,(float)style.scale,(float)style.scale);
        pose.mulPose(Axis.ZP.rotationDegrees((float)((left?-1:1)*style.roll)));
    }
    public static void normalize(ClientConfig c){
        if(c.heldItemStyle==null)c.heldItemStyle=new ItemViewStyle();c.heldItemStyle.normalize();
        if(c.heldItemOverrides==null)c.heldItemOverrides=new java.util.LinkedHashMap<>();
        var result=new java.util.LinkedHashMap<String,ItemViewStyle>();
        for(var entry:c.heldItemOverrides.entrySet()){if(result.size()>=64)break;String id=entry.getKey();var style=entry.getValue();
            if(id==null||id.length()>128||!id.matches("[a-z0-9_.-]+:[a-z0-9/._-]+")||style==null)continue;style.normalize();result.put(id,style);
        }c.heldItemOverrides=result;
    }
}
