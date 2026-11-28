package work.verification;

import java.nio.file.Files;
import java.util.List;
import net.minecraft.ChatFormatting;
import net.minecraft.SharedConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.ServerList;
import net.minecraft.client.gui.screens.multiplayer.JoinMultiplayerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.status.ServerStatus;

/** Local styled-text fixtures only. No connection or ping is made to a real server. */
final class ServerMenuFixture {
    static void prepare(Minecraft mc) {
        if(!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION")))
            throw new IllegalStateException("Server text fixtures require the disposable game directory");
        var list=new ServerList(mc);
        while(list.size()>0)list.remove(list.get(0));
        for(String name:List.of("Raichi SMP","Survival world","Creative community"))
            list.add(new ServerData(name,"127.0.0.1:1",ServerData.Type.OTHER),false);
        list.save();
    }
    static void apply(JoinMultiplayerScreen screen) {
        var list=screen.getServers();
        Component[] lines={
            Component.literal("            RAICHI ").withStyle(ChatFormatting.BOLD,ChatFormatting.LIGHT_PURPLE)
                .append(Component.literal("SMP\n").withStyle(ChatFormatting.WHITE))
                .append(Component.literal("    Survival · Economy · Semi-Vanilla").withStyle(s->s.withBold(false).withColor(ChatFormatting.GRAY))),
            Component.literal("Survival ").withStyle(ChatFormatting.BOLD,ChatFormatting.GREEN)
                .append(Component.literal("◆ ").withStyle(ChatFormatting.GOLD))
                .append(Component.literal("Adventure\n").withStyle(ChatFormatting.AQUA))
                .append(Component.literal("Build, explore and play together").withStyle(s->s.withBold(false).withItalic(true).withColor(ChatFormatting.GRAY))),
            Component.literal("CREATIVE ").withStyle(ChatFormatting.BOLD,ChatFormatting.AQUA)
                .append(Component.literal("• ").withStyle(ChatFormatting.WHITE))
                .append(Component.literal("BUILD\n").withStyle(ChatFormatting.YELLOW))
                .append(Component.literal("A place for your next idea").withStyle(s->s.withBold(false).withColor(ChatFormatting.GRAY)))
        };
        for(int i=0;i<list.size();i++){
            var row=list.get(i);row.setState(ServerData.State.SUCCESSFUL);
            row.motd=lines[i];row.status=Component.literal((i+1)+"/500");
            row.protocol=SharedConstants.getCurrentVersion().protocolVersion();
            row.version=Component.literal(SharedConstants.getCurrentVersion().name());
            row.players=new ServerStatus.Players(500,i+1,List.of());row.playerList=List.of();row.ping=28;
        }
    }
    static void verify(JoinMultiplayerScreen screen,net.minecraft.client.gui.Font font){
        var list=screen.children().stream().filter(c->c instanceof net.minecraft.client.gui.screens.multiplayer.ServerSelectionList)
            .map(c->(net.minecraft.client.gui.screens.multiplayer.ServerSelectionList)c).findFirst().orElseThrow();
        var entry=list.children().stream().filter(c->c instanceof net.minecraft.client.gui.screens.multiplayer.ServerSelectionList.OnlineServerEntry)
            .map(c->(net.minecraft.client.gui.screens.multiplayer.ServerSelectionList.OnlineServerEntry)c).findFirst().orElseThrow();
        var data=entry.getServerData();String original=data.motd.getString();
        int width=Math.max(0,entry.getContentWidth()-35),left=entry.getContentX()+35;
        var lines=font.split(in.raichi.client.ui.NativeMenuText.component(data.motd,false),entry.getContentWidth()-34);
        if(lines.size()<2)throw new AssertionError("Padded two-line server fixture must retain two lines");
        for(var line:lines.subList(0,2)){
            var placement=in.raichi.client.ui.NativeServerTextLayout.place(font,line,left,width);
            if(!placement.centered()||Math.abs((placement.x()+placement.leadingWidth())*2+placement.visibleWidth()-(left*2+width))>1)
                throw new AssertionError("Server-authored padded MOTD must center its visible text with actual font metrics");
        }
        for(String text:List.of("Survival world"," One intentional space")){
            var ordinary=in.raichi.client.ui.NativeMenuText.component(text,false).getVisualOrderText();
            if(in.raichi.client.ui.NativeServerTextLayout.place(font,ordinary,left,width).centered())
                throw new AssertionError("Ordinary left-aligned MOTD must retain its origin");
        }
        var longLine=in.raichi.client.ui.NativeMenuText.component("    "+"A".repeat(200),false).getVisualOrderText();
        if(in.raichi.client.ui.NativeServerTextLayout.place(font,longLine,left,20).centered())throw new AssertionError("Overlong MOTD retains vanilla layout");
        boolean[] purple={false};lines.getFirst().accept((index,style,codepoint)->{if(style.getColor()!=null&&style.getColor().getValue()==0xFF55FF)purple[0]=true;return true;});
        if(!purple[0]||!data.motd.getString().equals(original)||data.ping!=28||data.state()!=ServerData.State.SUCCESSFUL)
            throw new AssertionError("MOTD color/content and server ping state must remain untouched");
    }
}
