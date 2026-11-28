package in.raichi.client.tools;
import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.screens.packs.PackSelectionModel;
import java.util.*;
import java.util.stream.Stream;
/** Organize only the available list. Active pack priority and required packs stay native. */
public final class PackOrganizer {
    private PackOrganizer(){ }
    public static Stream<PackSelectionModel.Entry> available(Stream<PackSelectionModel.Entry> original){
        if(!RaichiClient.effectiveEnabled("pack_organizer"))return original;
        var c=RaichiClient.CONFIG;String query=c.packSearch.strip().toLowerCase(Locale.ROOT);
        var stream=query.isBlank()?original:original.filter(p->(p.getId()+" "+p.getTitle().getString()+" "+p.getDescription().getString()).toLowerCase(Locale.ROOT).contains(query));
        var favorites=favorites();
        if(c.packSort.equals("TITLE"))stream=stream.sorted(Comparator.comparing((PackSelectionModel.Entry p)->!favorites.contains(p.getId())).thenComparing(p->p.getTitle().getString(),String.CASE_INSENSITIVE_ORDER));
        else if(c.packSort.equals("ID"))stream=stream.sorted(Comparator.comparing((PackSelectionModel.Entry p)->!favorites.contains(p.getId())).thenComparing(PackSelectionModel.Entry::getId,String.CASE_INSENSITIVE_ORDER));
        else if(!favorites.isEmpty())stream=stream.sorted(Comparator.comparing(p->!favorites.contains(p.getId())));
        return stream;
    }
    public static Set<String> favorites(){return new LinkedHashSet<>(Arrays.asList(RaichiClient.CONFIG.packFavorites.split("\n",256)));}
    public static void favorite(String id){var values=favorites();values.remove("");if(!values.remove(id)&&values.size()<128)values.add(id);RaichiClient.CONFIG.packFavorites=String.join("\n",values);RaichiClient.CONFIG.save();}
    public static String save(String name){
        name=name==null?"":name.strip();if(name.isBlank()||name.length()>48)return "Use a pack profile name of 1–48 characters";
        var c=RaichiClient.CONFIG;if(c.packLayouts.size()>=24&&!c.packLayouts.containsKey(name))return "24 pack profiles saved; remove one first";
        var ids=net.minecraft.client.Minecraft.getInstance().getResourcePackRepository().getSelectedIds().stream().limit(256).toList();c.packLayouts.put(name,new ArrayList<>(ids));c.save();return "Saved pack order · "+name;
    }
    public static String stage(String name){
        var c=RaichiClient.CONFIG;var ids=c.packLayouts.get(name);if(ids==null)return "Choose a saved pack profile first";
        var repo=net.minecraft.client.Minecraft.getInstance().getResourcePackRepository();
        for(String id:ids){var pack=repo.getPack(id);if(pack==null)return "Missing pack: "+id+" · current packs unchanged";if(pack.getCompatibility()!=net.minecraft.server.packs.repository.PackCompatibility.COMPATIBLE)return "Review incompatible pack in Minecraft: "+id+" · current packs unchanged";}
        repo.setSelected(ids);return "Pack order ready for Minecraft's pack screen";
    }
    public static void normalize(in.raichi.client.config.ClientConfig c){
        c.packSearch=c.packSearch==null?"":c.packSearch.substring(0,Math.min(128,c.packSearch.length()));
        if(!List.of("ORIGINAL","TITLE","ID").contains(c.packSort))c.packSort="ORIGINAL";
        c.packFavorites=c.packFavorites==null?"":c.packFavorites.substring(0,Math.min(8192,c.packFavorites.length()));
        if(c.packLayouts==null)c.packLayouts=new LinkedHashMap<>();var safe=new LinkedHashMap<String,List<String>>();
        for(var entry:c.packLayouts.entrySet()){if(safe.size()>=24)break;var name=entry.getKey();var list=entry.getValue();if(name==null||name.isBlank()||name.length()>48||list==null)continue;safe.put(name,list.stream().filter(Objects::nonNull).filter(id->!id.isBlank()&&id.length()<=256).distinct().limit(256).toList());}c.packLayouts=safe;
    }
}
