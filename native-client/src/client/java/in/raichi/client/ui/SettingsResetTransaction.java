package in.raichi.client.ui;

import java.util.*;
import java.util.function.*;

/** A bounded, one-use undo. Later edits and replaced settings objects win. */
public final class SettingsResetTransaction {
    public record Slot(String id,Supplier<String> read,Consumer<String> write,BooleanSupplier valid,String baseline) { }
    private record Change(Slot slot,String before,String after) { }
    public record Result(int changed,int preserved) { }
    private final List<Change> changes;
    private boolean consumed;
    private SettingsResetTransaction(List<Change> changes){this.changes=List.copyOf(changes);}
    public static SettingsResetTransaction apply(List<Slot> slots){
        if(slots.size()>4096)throw new IllegalArgumentException("Reset scope too large");
        var staged=new ArrayList<Change>();var ids=new HashSet<String>();
        for(var slot:slots){if(!ids.add(slot.id())||!slot.valid().getAsBoolean())continue;String before=slot.read().get();if(!Objects.equals(before,slot.baseline()))staged.add(new Change(slot,before,slot.baseline()));}
        var applied=new ArrayList<Change>();
        try{for(var change:staged){if(!change.slot.valid().getAsBoolean()||!Objects.equals(change.slot.read().get(),change.before))throw new IllegalStateException("Settings changed during reset");applied.add(change);change.slot.write().accept(change.after);}}
        catch(RuntimeException failure){for(int i=applied.size()-1;i>=0;i--){var change=applied.get(i);try{if(change.slot.valid().getAsBoolean()&&Objects.equals(change.slot.read().get(),change.after))change.slot.write().accept(change.before);}catch(RuntimeException ignored){ }}throw failure;}
        return new SettingsResetTransaction(staged);
    }
    public int size(){return changes.size();}
    public Result undo(){if(consumed)return new Result(0,0);consumed=true;int restored=0,preserved=0;
        for(var change:changes){if(change.slot.valid().getAsBoolean()&&Objects.equals(change.slot.read().get(),change.after)){change.slot.write().accept(change.before);restored++;}else preserved++;}
        return new Result(restored,preserved);
    }
}
