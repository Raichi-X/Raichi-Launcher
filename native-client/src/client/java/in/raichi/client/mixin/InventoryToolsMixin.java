package in.raichi.client.mixin;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.InventoryTools;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.inventory.ClickType;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractContainerScreen.class)
public abstract class InventoryToolsMixin extends net.minecraft.client.gui.screens.Screen {
    protected InventoryToolsMixin(net.minecraft.network.chat.Component title){super(title);}
    @Shadow protected int leftPos;
    @Shadow protected int topPos;
    @org.spongepowered.asm.mixin.Unique private in.raichi.client.ui.StudioEditBox raichi$find;
    @Inject(method="init",at=@At("TAIL"))
    private void raichi$search(CallbackInfo ci){
        raichi$find=null;
        if(!RaichiClient.effectiveEnabled("inventory_tools")||topPos<28)return;
        // Native containers only. Mod screens keep their own field composition.
        if(!java.util.Set.of(net.minecraft.client.gui.screens.inventory.InventoryScreen.class,net.minecraft.client.gui.screens.inventory.ContainerScreen.class,net.minecraft.client.gui.screens.inventory.ShulkerBoxScreen.class,net.minecraft.client.gui.screens.inventory.HopperScreen.class,net.minecraft.client.gui.screens.inventory.CraftingScreen.class,net.minecraft.client.gui.screens.inventory.FurnaceScreen.class).contains(((Object)this).getClass()))return;
        int x=leftPos,y=topPos-25,w=144;
        if(children().stream().anyMatch(child->child instanceof net.minecraft.client.gui.components.AbstractWidget widget&&widget.visible&&x<widget.getRight()&&x+w>widget.getX()&&y<widget.getBottom()&&y+21>widget.getY()))return;
        raichi$find=new in.raichi.client.ui.StudioEditBox(font,x,y,w,21,net.minecraft.network.chat.Component.literal("Find inventory item"));
        raichi$find.setLeadingIcon("Search");raichi$find.setHint(net.minecraft.network.chat.Component.literal("Find an item…"));raichi$find.setMaxLength(96);raichi$find.setValue(InventoryTools.query);raichi$find.setResponder(value->InventoryTools.query=value);
        raichi$find.setTooltip(net.minecraft.client.gui.components.Tooltip.create(in.raichi.client.ui.StudioText.tooltip("Highlights matches; items and their actions stay visible.")));raichi$find.setTooltipDelay(java.time.Duration.ofMillis(350));addRenderableWidget(raichi$find);
    }
    @Shadow protected Slot hoveredSlot;
    @Inject(method="slotClicked",at=@At("HEAD"),cancellable=true)
    private void raichi$click(Slot slot,int id,int button,ClickType type,CallbackInfo ci){if(InventoryTools.blocked(slot,type)){InventoryTools.notice("Protected slot · unlock with the Inventory lock key");ci.cancel();}}
    @Inject(method="keyPressed",at=@At("HEAD"),cancellable=true)
    private void raichi$lock(KeyEvent event,CallbackInfoReturnable<Boolean> cir){
        if((raichi$find==null||!raichi$find.isFocused())&&RaichiClient.effectiveEnabled("inventory_tools")&&RaichiClient.inventoryLockKey!=null&&RaichiClient.inventoryLockKey.matches(event)&&hoveredSlot!=null){InventoryTools.toggle(hoveredSlot);cir.setReturnValue(true);}
    }
    @Inject(method="renderSlot",at=@At("TAIL"))
    private void raichi$highlight(GuiGraphics g,Slot slot,int mx,int my,CallbackInfo ci){
        if(!RaichiClient.effectiveEnabled("inventory_tools"))return;
        boolean locked=InventoryTools.locked(slot);
        if(locked||!InventoryTools.query.isBlank()&&InventoryTools.matches(slot.getItem())){
            int color=locked?0xFFE9C78F:RaichiClient.CONFIG.hudAccentArgb;
            g.fill(slot.x,slot.y,slot.x+16,slot.y+1,color);g.fill(slot.x,slot.y+15,slot.x+16,slot.y+16,color);g.fill(slot.x,slot.y,slot.x+1,slot.y+16,color);g.fill(slot.x+15,slot.y,slot.x+16,slot.y+16,color);
            if(locked)g.fill(slot.x+12,slot.y+1,slot.x+15,slot.y+4,color);
        }
    }
}
