package work.verification;

import in.raichi.client.RaichiClient;
import in.raichi.client.hud.HudVisualRenderer;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.render.state.GuiRenderState;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen;
import net.minecraft.client.gui.screens.inventory.InventoryScreen;
import net.minecraft.client.gui.screens.inventory.tooltip.ClientTooltipComponent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.Style;
import net.minecraft.util.FormattedCharSequence;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.GameType;

/** Regression coverage only; never ship this class or import a personal world. */
final class InventoryTooltipChecks {
    private static final EquipmentSlot[] SLOTS={EquipmentSlot.HEAD,EquipmentSlot.CHEST,EquipmentSlot.LEGS,EquipmentSlot.FEET};
    private static boolean firstLoadPassed;
    private static int inventoryFrames,tooltipRequests;
    private InventoryTooltipChecks(){ }

    /** Run at mod initialization, before any screen can lazily construct a text tooltip. */
    static void firstLoad(){
        var tooltip=ClientTooltipComponent.create(FormattedCharSequence.forward("Inventory first-load regression",Style.EMPTY));
        if(!(tooltip instanceof net.minecraft.client.gui.screens.inventory.tooltip.ClientTextTooltip))throw new AssertionError("Native text tooltip was not constructed");
        firstLoadPassed=true;
        System.out.println("RAICHI_INVENTORY_REGRESSION: PASS native text tooltip first-load transformation");
    }
    static boolean firstLoadPassed(){return firstLoadPassed;}

    static void armor(Minecraft mc,BiConsumer<Boolean,String> check){
        requireDisposable(mc);
        var c=RaichiClient.CONFIG;
        String display=c.armorDisplay,orientation=c.armorOrientation;
        boolean names=c.armorShowNames,empty=c.armorShowEmpty,main=c.armorMainHand,off=c.armorOffHand;
        boolean percent=c.armorPercent,bars=c.armorBars,counts=c.armorItemCounts,protection=c.armorProtection;
        boolean[] enabled={c.armorHelmet,c.armorChest,c.armorLeggings,c.armorBoots};
        List<ItemStack> equipped=new ArrayList<>();for(var slot:SLOTS)equipped.add(mc.player.getItemBySlot(slot));
        try{
            c.armorDisplay="ITEMS";c.armorShowEmpty=false;c.armorMainHand=false;c.armorOffHand=false;
            c.armorDisplay="TEXT";
            check.accept(HudVisualRenderer.structured("armor"),"Legacy text-only armor mode still selects the native item renderer");
            c.armorDisplay="ITEMS";
            c.armorHelmet=c.armorChest=c.armorLeggings=c.armorBoots=true;
            c.armorPercent=c.armorBars=c.armorItemCounts=true;c.armorProtection=false;
            var appearance=c.placement("armor").copy();appearance.padding=0;appearance.textSize=1;
            for(String direction:List.of("HORIZONTAL","VERTICAL")){
                c.armorOrientation=direction;c.armorShowNames=false;
                var expected=HudVisualRenderer.size("armor",appearance,false);
                c.armorShowNames=true;
                var actual=HudVisualRenderer.size("armor",appearance,false);
                var graphics=new RecordingGraphics(mc);
                HudVisualRenderer.draw(graphics,"armor",appearance,actual,false,Component::literal);
                check.accept(actual.equals(expected),direction+" armor bounds ignore legacy armorShowNames=true");
                check.accept(graphics.items==4&&graphics.decorations==4,direction+" armor calls native item models and decoration renderer for all four actual stacks");
                check.accept(graphics.text.size()==4&&graphics.text.stream().allMatch(s->s.matches("[0-9]+%")),direction+" ITEMS shows only four durability percentages, never item names");
                check.accept(graphics.textPositions.size()==4&&graphics.itemPositions.size()==4&&java.util.stream.IntStream.range(0,4).allMatch(i->graphics.textPositions.get(i).y>=graphics.itemPositions.get(i).y+16),direction+" places durability percentages below every actual native armor icon");
            }
            for(var slot:SLOTS)mc.player.setItemSlot(slot,ItemStack.EMPTY);
            check.accept(HudVisualRenderer.armor(mc,false).isEmpty(),"Empty live equipment contains no substituted diamond sample stacks");
            check.accept(!RaichiClient.HUD.previewUsesSample("armor"),"Editor preserves empty live equipment instead of enabling sample armor");
            c.armorShowEmpty=true;
            var emptyGraphics=new RecordingGraphics(mc);var emptySize=HudVisualRenderer.size("armor",appearance,false);
            HudVisualRenderer.draw(emptyGraphics,"armor",appearance,emptySize,false,Component::literal);
            check.accept(emptyGraphics.items==0&&emptyGraphics.text.isEmpty(),"Empty-slot mode draws no item models, item names or invented durability");
        }finally{
            for(int i=0;i<SLOTS.length;i++)mc.player.setItemSlot(SLOTS[i],equipped.get(i));
            c.armorDisplay=display;c.armorOrientation=orientation;c.armorShowNames=names;c.armorShowEmpty=empty;
            c.armorMainHand=main;c.armorOffHand=off;c.armorPercent=percent;c.armorBars=bars;c.armorItemCounts=counts;c.armorProtection=protection;
            c.armorHelmet=enabled[0];c.armorChest=enabled[1];c.armorLeggings=enabled[2];c.armorBoots=enabled[3];
        }
    }

    static void openCreative(Minecraft mc){
        requireDisposable(mc);
        // Minecraft's own InventoryScreen routes a creative player to its exact
        // CreativeModeInventoryScreen, matching the user's reported screen.
        mc.setScreen(new InventoryScreen(mc.player));
        if(!(mc.screen instanceof CreativeModeInventoryScreen))throw new AssertionError("Expected native creative inventory");
        attachTooltip(mc);
    }
    static void requestSurvival(Minecraft mc){
        requireDisposable(mc);mc.setScreen(null);
        var server=mc.getSingleplayerServer();var uuid=mc.player.getUUID();
        server.execute(()->{var player=server.getPlayerList().getPlayer(uuid);if(player!=null)player.setGameMode(GameType.SURVIVAL);});
    }
    static void requestCreative(Minecraft mc){
        requireDisposable(mc);mc.setScreen(null);
        var server=mc.getSingleplayerServer();var uuid=mc.player.getUUID();
        server.execute(()->{var player=server.getPlayerList().getPlayer(uuid);if(player!=null)player.setGameMode(GameType.CREATIVE);});
    }
    static boolean creativeReady(Minecraft mc){return mc.player!=null&&mc.player.hasInfiniteMaterials();}
    static boolean survivalReady(Minecraft mc){return mc.player!=null&&!mc.player.hasInfiniteMaterials();}
    static void openSurvival(Minecraft mc){
        requireDisposable(mc);mc.setScreen(new InventoryScreen(mc.player));
        if(mc.screen.getClass()!=InventoryScreen.class)throw new AssertionError("Expected exact native survival InventoryScreen");
        attachTooltip(mc);
    }
    private static void attachTooltip(Minecraft mc){
        inventoryFrames=tooltipRequests=0;
        var stack=mc.player.getItemBySlot(EquipmentSlot.HEAD).copy();
        ScreenEvents.afterRender(mc.screen).register((screen,g,mx,my,dt)->{
            inventoryFrames++;
            // The actual deferred item-tooltip pipeline constructs text/image
            // components and runs both Raichi's tooltip mixins during drawing.
            g.setTooltipForNextFrame(mc.font,stack,screen.width/2+104,screen.height/2-50);
            tooltipRequests++;
        });
    }
    static void rendered(Minecraft mc,BiConsumer<Boolean,String> check){
        check.accept(mc.screen instanceof AbstractContainerScreen<?>,"Native inventory remains open after its render loop");
        check.accept(inventoryFrames>=20&&tooltipRequests>=20,"Native inventory and deferred item-tooltip pipeline rendered repeatedly without transformation crash");
    }
    private static void requireDisposable(Minecraft mc){
        if(mc.player==null||mc.getSingleplayerServer()==null||!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION")))
            throw new IllegalStateException("Inventory regression is restricted to the marked disposable integrated world");
    }
    private static final class RecordingGraphics extends GuiGraphics {
        int items,decorations;final List<String> text=new ArrayList<>();
        final List<org.joml.Vector2f> itemPositions=new ArrayList<>(),textPositions=new ArrayList<>();
        RecordingGraphics(Minecraft mc){super(mc,new GuiRenderState(),0,0);}
        @Override public void renderItem(ItemStack stack,int x,int y){items++;itemPositions.add(pose().transformPosition(x,y,new org.joml.Vector2f()));}
        @Override public void renderItemDecorations(Font font,ItemStack stack,int x,int y){decorations++;}
        @Override public void drawString(Font font,Component value,int x,int y,int color,boolean shadow){text.add(value.getString());textPositions.add(pose().transformPosition(x,y,new org.joml.Vector2f()));}
    }
}
