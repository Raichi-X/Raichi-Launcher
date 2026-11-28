package in.raichi.client.ui;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;

/** Search and route identity shared by the complete feature library. */
public final class StudioFeatureIndex {
    public record Entry(String title,String description,String route,String keywords) { }
    private StudioFeatureIndex(){ }
    public static List<Entry> search(List<Entry> entries,String query){
        var unique=new LinkedHashMap<String,Entry>();
        for(var entry:entries)unique.putIfAbsent(entry.route().toLowerCase(Locale.ROOT),entry);
        var words=(query==null?"":query).strip().toLowerCase(Locale.ROOT).split("\\s+");
        return unique.values().stream().filter(entry->{
            String text=(entry.title()+" "+entry.description()+" "+entry.route().replace('_',' ')+" "+entry.keywords()).toLowerCase(Locale.ROOT);
            for(String word:words)if(!text.contains(word))return false;
            return true;
        }).sorted(Comparator.comparing(Entry::title,String.CASE_INSENSITIVE_ORDER).thenComparing(Entry::route)).toList();
    }
}
