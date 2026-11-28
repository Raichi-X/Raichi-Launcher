package in.raichi.client.hud;
import in.raichi.client.RaichiClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.toasts.SystemToast;
import net.minecraft.network.chat.Component;
import java.util.List;
public final class ClientTimers {
    private ClientTimers(){}
    public static void tick(Minecraft mc){
        boolean changed=false;
        for(var entry:RaichiClient.TIMER_KEYBINDS.entrySet())while(entry.getValue().consumeClick()){
            if(mc.screen!=null||mc.player==null||!RaichiClient.effectiveEnabled("stopwatch"))continue;
            int slot=Integer.parseInt(entry.getKey().substring("timer_slot_".length()));
            for(var timer:RaichiClient.CONFIG.timers)if(timer.keySlot==slot){timer.toggle();changed=true;break;}
        }
        for(var timer:RaichiClient.CONFIG.timers)if(timer.running&&timer.durationSeconds>0&&timer.remaining()==0){
            timer.running=false;timer.elapsedMillis=timer.durationSeconds*1000;changed=true;
            if(!RaichiClient.CONFIG.vanillaLook&&RaichiClient.effectiveEnabled("stopwatch"))SystemToast.add(mc.getToastManager(),SystemToast.SystemToastId.PERIODIC_NOTIFICATION,Component.literal(timer.name),Component.literal("Timer finished"));
        }
        if(changed)RaichiClient.CONFIG.save();
    }
    public static List<String> lines(){return RaichiClient.CONFIG.timers.stream().map(timer->(timer.durationSeconds>0?"Timer ":"Stopwatch ")+timer.name+" · "+timer.display()+(timer.running?"":timer.durationSeconds>0&&timer.remaining()==0?" · Finished":" · Paused")).toList();}
}
