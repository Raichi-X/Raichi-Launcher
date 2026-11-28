package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.*;
/** Focused previews for local workflows; no unrelated telemetry sample on data-management pages. */
final class LocalFeaturePreview {
    static boolean handles(String page){return Set.of("Scene","SkinLayers","AttackFeedback","ItemPresentation","Elytra","NativeMusic","NativeSurface").contains(page);}
    static void draw(GuiGraphics g,Font font,String page,int x,int y,int width,int height){
        var mc=net.minecraft.client.Minecraft.getInstance();var c=RaichiClient.CONFIG;
        if(page.equals("SkinLayers")&&mc.player!=null){var renderer=mc.getEntityRenderDispatcher().getPlayerRenderer(mc.player);var state=renderer.createRenderState();renderer.extractRenderState(mc.player,state,mc.getDeltaTracker().getGameTimeDeltaPartialTick(false));state.bodyRot=state.yRot=state.xRot=0;state.nameTag=null;float scale=Math.min(width/2.7f,(height-32)/2.4f);var rotation=new org.joml.Quaternionf().rotateZ((float)Math.PI).rotateY((float)Math.toRadians(-24));g.enableScissor(x,y,x+width,y+height-32);try{g.submitEntityRenderState(state,scale,new org.joml.Vector3f(0,mc.player.getBbHeight()/2,0),rotation,null,x,y,x+width,y+height-32);}finally{g.disableScissor();}StudioText.center(g,font,"Selected skin · classic / slim",x+width/2,y+height-20,StudioTheme.MUTED);return;}
        if(page.equals("AttackFeedback")||page.equals("Elytra")){String id=page.equals("Elytra")?"elytra_tools":"damage_feedback";RaichiClient.HUD.renderStyledPreview(g,id,x+10,y+15,width-20,height-30,null);return;}
        if(page.equals("ItemPresentation")){var items=List.of(new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.POTION),new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.DIAMOND_SWORD),new net.minecraft.world.item.ItemStack(net.minecraft.world.item.Items.ENCHANTED_BOOK));int start=x+Math.max(10,(width-110)/2);for(int i=0;i<items.size();i++){g.renderItem(items.get(i),start+i*38,y+45);g.renderItemDecorations(font,items.get(i),start+i*38,y+45);}text(g,font,List.of("Original sample item models","Native glint and item decorations","Flat icons apply to world drops","Hotbar layout changes in gameplay"),x,y+100,width,height-100);return;}
        if(page.equals("NativeSurface")){for(int i=0;i<3;i++){int top=y+25+i*52;StudioText.rounded(g,x+14,top,width-28,34,5,MenuButtonVisuals.surface(i==0?MenuButtonVisuals.Kind.PRIMARY:MenuButtonVisuals.Kind.QUIET,true,i==1?1:0));StudioText.roundedOutline(g,x+14,top,width-28,34,5,MenuButtonVisuals.stroke(i==0?MenuButtonVisuals.Kind.PRIMARY:MenuButtonVisuals.Kind.QUIET,true,i==1?1:0));StudioText.center(g,font,i==0?"Primary action":i==1?"Hovered action":"Native action",x+width/2,top+12,StudioTheme.TEXT);}return;}
        if(page.equals("NativeMusic")){text(g,font,List.of("Native music player",in.raichi.client.creator.NativeMusic.status(),"Installed tracks and local OGG","Music category / master volume","Explicit Play and Stop controls",in.raichi.client.creator.NativeMusic.positionalStatus()),x,y+20,width,height-20);return;}
        text(g,font,List.of("Scene composition","Color affects only the world","Brightness · contrast · hue · saturation","Motion uses the previous world frame","Reduced motion skips the history","Opening menus releases GPU copies"),x,y+25,width,height-25);
    }
    private static void text(GuiGraphics g,Font font,List<String> lines,int x,int y,int width,int height){int row=y;for(String line:lines){if(row>y+height-18)break;StudioText.draw(g,font,StudioText.fit(font,line,width-20,false),x+10,row,StudioTheme.MUTED,false);row+=28;}}
}
