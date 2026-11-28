package in.raichi.client.ui;

import java.util.HashMap;
import java.util.Map;

/** Each destination owns its selection and scroll, independent of page visits. */
public final class StudioHubViewState {
    public record State(int section,String selected,String tab,String query,double scroll) { }
    private static final Map<String,State> SAVED=new HashMap<>();
    private StudioHubViewState(){ }
    public static void save(String category,State state){SAVED.put(category,state);}
    public static State get(String category){return SAVED.get(category);}
}
