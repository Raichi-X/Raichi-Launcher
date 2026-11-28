package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.List;

/** Bounded in-memory history. Messages/signatures stay owned by Minecraft. */
public final class ChatTools {
    public record Entry(String time,Component message){ }
    private static final ArrayDeque<Entry> HISTORY=new ArrayDeque<>();
    private static final DateTimeFormatter CLOCK=DateTimeFormatter.ofPattern("HH:mm");
    private static Object connection;
    private ChatTools(){ }
    public static void tick(Minecraft mc){if(connection!=mc.getConnection()){connection=mc.getConnection();HISTORY.clear();}}
    public static Component incoming(Component original){
        if(!RaichiClient.effectiveEnabled("chat_tools"))return original;
        tick(Minecraft.getInstance());
        String time=LocalTime.now().format(CLOCK);HISTORY.addLast(new Entry(time,original.copy()));while(HISTORY.size()>200)HISTORY.removeFirst();
        if(!RaichiClient.CONFIG.chatTimestamps)return original;
        return Component.literal("["+time+"] ").withStyle(s->s.withColor(RaichiClient.CONFIG.hudAccentArgb&0xFFFFFF)).append(original);
    }
    public static List<Entry> search(String query){String q=query.toLowerCase(java.util.Locale.ROOT);return HISTORY.stream().filter(e->e.message().getString().toLowerCase(java.util.Locale.ROOT).contains(q)).toList();}
    public static void clear(){HISTORY.clear();}
    public static String outgoing(String original){
        if(!RaichiClient.effectiveEnabled("chat_tools"))return original;
        String[] aliases=RaichiClient.CONFIG.chatAliases.split(";",16);
        for(String alias:aliases){int equals=alias.indexOf('=');if(equals<1)continue;String key=alias.substring(0,equals).strip();if(key.startsWith("!")&&original.equals(key)){String result=alias.substring(equals+1).strip();if(!result.isBlank()&&!result.startsWith("/"))return result.length()>256?result.substring(0,256):result;}}
        return original;
    }
    public static String template(int slot){String[] values=RaichiClient.CONFIG.chatTemplates.split("\\|",-1);return slot<values.length?values[slot].strip():"";}
    public static String command(String original){
        if(!RaichiClient.effectiveEnabled("chat_tools"))return original;
        int space=original.indexOf(' ');String first=space<0?original:original.substring(0,space);
        for(String alias:RaichiClient.CONFIG.chatAliases.split(";",16)){
            int equals=alias.indexOf('=');if(equals<2)continue;String key=alias.substring(0,equals).strip();
            if(key.startsWith("/")&&key.substring(1).equals(first)){
                String target=alias.substring(equals+1).strip();if(target.startsWith("/"))target=target.substring(1);
                if(target.isBlank()||target.chars().anyMatch(Character::isISOControl))return original;
                String expanded=target+(space<0?"":original.substring(space));return expanded.length()<=256?expanded:original;
            }
        }return original;
    }
}
