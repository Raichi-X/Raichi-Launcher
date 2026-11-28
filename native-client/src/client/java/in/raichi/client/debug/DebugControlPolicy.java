package in.raichi.client.debug;

import java.util.EnumMap;

/** One deliberate action per press; blocked input is consumed rather than replayed later. */
public final class DebugControlPolicy {
    public enum Action { OVERLAY, PIE, GRAPH }
    private final EnumMap<Action,Boolean> held=new EnumMap<>(Action.class);
    private boolean visible;
    public boolean press(Action action,boolean clicked,boolean down,boolean allowed){
        boolean previous=held.getOrDefault(action,false);held.put(action,down);
        return allowed&&clicked&&!previous;
    }
    /** Defaults apply only on an observed closed-to-open transition in eligible gameplay. */
    public boolean openPie(boolean nowVisible,boolean allowed,boolean enabled){
        boolean opening=nowVisible&&!visible;visible=nowVisible;
        return opening&&allowed&&enabled;
    }
    public void contextChanged(boolean nowVisible){visible=nowVisible;}
}
