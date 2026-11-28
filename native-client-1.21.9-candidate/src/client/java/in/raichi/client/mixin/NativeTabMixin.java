package in.raichi.client.mixin;

import com.llamalad7.mixinextras.injector.ModifyReturnValue;
import com.llamalad7.mixinextras.injector.wrapmethod.WrapMethod;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import in.raichi.client.RaichiClient;
import in.raichi.client.hud.NativeHudPresentation;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.PlayerTabOverlay;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.Scoreboard;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import java.util.ArrayList;
import java.util.List;

@Mixin(PlayerTabOverlay.class)
public abstract class NativeTabMixin {
    @Shadow private Component header;
    @Shadow private Component footer;
    @Shadow protected abstract List<PlayerInfo> getPlayerInfos();
    @Shadow public abstract Component getNameForDisplay(PlayerInfo player);
    private NativeHudPresentation.Bounds raichi$bounds(int width,Scoreboard board,Objective objective){
        var mc=Minecraft.getInstance();var font=mc.font;var players=getPlayerInfos();int nameWidth=0,scoreWidth=0;
        for(var player:players){
            nameWidth=Math.max(nameWidth,font.width(NativeHudPresentation.text(getNameForDisplay(player))));
            if(objective!=null&&objective.getRenderType()!=net.minecraft.world.scores.criteria.ObjectiveCriteria.RenderType.HEARTS){
                var info=board.getPlayerScoreInfo(net.minecraft.world.scores.ScoreHolder.fromGameProfile(player.getProfile()),objective);
                int measured=font.width(NativeHudPresentation.text(net.minecraft.world.scores.ReadOnlyScoreInfo.safeFormatValue(info,objective.numberFormatOrDefault(net.minecraft.network.chat.numbers.StyledFormat.PLAYER_LIST_DEFAULT))));
                scoreWidth=Math.max(scoreWidth,measured>0?font.width(" ")+measured:0);
            }
        }
        int count=players.size(),columns=1,rows=count;while(rows>20)rows=(count+ ++columns-1)/columns;
        boolean heads=mc.isLocalServer()||mc.getConnection()!=null&&mc.getConnection().getConnection().isEncrypted();
        int scores=objective==null?0:objective.getRenderType()==net.minecraft.world.scores.criteria.ObjectiveCriteria.RenderType.HEARTS?90:scoreWidth;
        int column=Math.min(columns*((heads?9:0)+nameWidth+scores+13),Math.max(1,width-50))/columns;
        int total=column*columns+(columns-1)*5,height=rows*9;
        if(header!=null){var lines=font.split(NativeHudPresentation.text(header),Math.max(1,width-50));for(var line:lines)total=Math.max(total,font.width(line));height+=lines.size()*9+1;}
        if(footer!=null){var lines=font.split(NativeHudPresentation.text(footer),Math.max(1,width-50));for(var line:lines)total=Math.max(total,font.width(line));height+=lines.size()*9+1;}
        return new NativeHudPresentation.Bounds(width/2-total/2-1,9,Math.max(2,2*(total/2)+2),Math.max(1,height+1));
    }
    @WrapMethod(method="render")
    private void raichi$render(GuiGraphics g,int width,Scoreboard board,Objective objective,Operation<Void> original){
        if(!NativeHudPresentation.active("tab")){original.call(g,width,board,objective);return;}
        var previousHeader=header;var previousFooter=footer;
        if(RaichiClient.CONFIG.tabHideHeader)header=null;if(RaichiClient.CONFIG.tabHideFooter)footer=null;
        try{NativeHudPresentation.renderTab(g,()->raichi$bounds(width,board,objective),()->original.call(g,width,board,objective));}
        finally{header=previousHeader;footer=previousFooter;}
    }
    @ModifyReturnValue(method="getPlayerInfos",at=@At("RETURN"))
    private List<PlayerInfo> raichi$ownFirst(List<PlayerInfo> original){
        var mc=Minecraft.getInstance();if(!NativeHudPresentation.active("tab")||!RaichiClient.CONFIG.tabOwnFirst||mc.player==null)return original;
        var ordered=new ArrayList<>(original);ordered.sort(java.util.Comparator.comparing(p->!p.getProfile().id().equals(mc.player.getUUID())));return ordered;
    }
    @ModifyReturnValue(method="getNameForDisplay",at=@At("RETURN"))
    private Component raichi$name(Component original,PlayerInfo player){
        if(!NativeHudPresentation.active("tab"))return original;
        var mc=Minecraft.getInstance();var c=RaichiClient.CONFIG;var name=original.copy();
        if(c.tabHighlightOwn&&mc.player!=null&&player.getProfile().id().equals(mc.player.getUUID()))name.withStyle(s->s.withColor(c.hudAccentArgb));
        int ping=player.getLatency();if(c.tabPingMode.equals("NUMBER")&&!(c.tabHideHighPing&&ping>500))name.append(Component.literal("  "+(ping<0?"—":ping)+" ms").withStyle(s->s.withColor(c.tabDynamicPingColor?(ping<150?0x79DCC5:ping<300?0xE9C78F:ping<600?0xE991A9:0xD26587):c.tabPingArgb)));
        return NativeHudPresentation.text(name);
    }
    @WrapMethod(method="renderPingIcon")
    private void raichi$ping(GuiGraphics g,int width,int x,int y,PlayerInfo player,Operation<Void> original){
        boolean hide=NativeHudPresentation.active("tab")&&(!RaichiClient.CONFIG.tabPingMode.equals("BARS")||(RaichiClient.CONFIG.tabHideHighPing&&player.getLatency()>500));
        if(hide)g.enableScissor(0,0,0,0);try{original.call(g,width,x,y,player);}finally{if(hide)g.disableScissor();}
    }
    @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/components/PlayerFaceRenderer;draw(Lnet/minecraft/client/gui/GuiGraphics;Lnet/minecraft/resources/ResourceLocation;IIIZZI)V"))
    private void raichi$head(GuiGraphics g,ResourceLocation id,int x,int y,int size,boolean hat,boolean upsideDown,int color,Operation<Void> original){original.call(g,id,x,y,size,hat,upsideDown,NativeHudPresentation.active("tab")&&!RaichiClient.CONFIG.tabHeads?0:color);}
    @WrapOperation(method="render",at=@At(value="INVOKE",target="Lnet/minecraft/client/gui/GuiGraphics;fill(IIIII)V"))
    private void raichi$card(GuiGraphics g,int x1,int y1,int x2,int y2,int color,Operation<Void> original){
        if(!NativeHudPresentation.active("tab")){original.call(g,x1,y1,x2,y2,color);return;}
        original.call(g,x1,y1,x2,y2,0);var p=RaichiClient.CONFIG.placement("tab");
        if(p.background){int base=p.backgroundArgb==0?RaichiClient.CONFIG.hudBackgroundArgb:p.backgroundArgb;int styled=NativeHudPresentation.opacity(base,p.opacity*(y2-y1<=9?.45:1));in.raichi.client.ui.StudioText.rounded(g,x1,y1,x2-x1,y2-y1,Math.min(y2-y1<=9?2:6,p.cornerRadius),styled);}
    }
}
