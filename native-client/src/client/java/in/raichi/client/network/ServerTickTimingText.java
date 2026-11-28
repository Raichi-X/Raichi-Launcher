package in.raichi.client.network;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Provenance is part of each primary value, not an optional generic HUD label. */
public final class ServerTickTimingText {
    private ServerTickTimingText(){ }
    public static List<String> lines(ServerTickTimingModel.Snapshot value,boolean showTarget,boolean showWork){
        boolean local=value.source()==ServerTickTimingModel.Source.LOCAL_SERVER_LOOP;
        String prefix=local?"Local measured":"Observed";
        String status=switch(value.phase()){
            case COLLECTING->"collecting timing";case STALE->"stale timing";case FROZEN->"server frozen";
            case STEPPING->"server stepping";case PAUSED->"server paused";case SPRINTING->"server sprinting";
            case UNSTABLE->"timing unstable";case LIVE->"timing unavailable";
        };
        var lines=new ArrayList<String>();
        lines.add(value.phase()==ServerTickTimingModel.Phase.LIVE&&value.ticksPerSecond().isPresent()
            ?prefix+" "+rateDecimal(value.ticksPerSecond().getAsDouble())+" tick/s":(local?"Local":"Observed")+" · "+status);
        if(showTarget&&value.announcedTarget().isPresent())lines.add((local?"Local target ":"Announced target ")+decimal(value.announcedTarget().getAsDouble())+" tick/s");
        if(local&&showWork&&value.averageTickWorkMillis().isPresent())lines.add("Tick work avg "+decimal(value.averageTickWorkMillis().getAsDouble())+" ms");
        return List.copyOf(lines);
    }
    private static String decimal(double value){return String.format(Locale.ROOT,"%.1f",value);}
    private static String rateDecimal(double value){return String.format(Locale.ROOT,value>0&&value<.1?"%.3f":"%.1f",value);}
}
