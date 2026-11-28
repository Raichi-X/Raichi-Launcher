package in.raichi.client.debug;

import java.util.*;

/** Pure selection, privacy and bounds for the client-observed debug panel. */
public final class CompactDebugModel {
    public record Field(String id,String label,boolean location){ }
    public static final List<Field> FIELDS=List.of(
        new Field("version","Game & client version",false),new Field("performance","FPS & frame pacing",false),
        new Field("memory","Java memory",false),new Field("java","Java runtime",false),
        new Field("allocation","Native heap allocation estimate",false),new Field("cpu","CPU description",false),
        new Field("gl","Graphics API & vendor",false),new Field("display","Framebuffer & GUI size",false),
        new Field("renderer","Rendered sections & entities",false),new Field("position","Player coordinates",true),
        new Field("block_position","Player block position",true),
        new Field("chunk","Current chunk & section",true),new Field("facing","Direction & view angles",true),
        new Field("dimension","Dimension",true),new Field("biome","Loaded biome",true),
        new Field("light","Local block & sky light",true),new Field("target","Observed target",true),
        new Field("connection","Connection & latency",false),new Field("difficulty","Reported & local difficulty",true),
        new Field("chunk_source","Client chunk cache",true),new Field("spawn","Integrated spawn state",true),
        new Field("post_effect","Vanilla post effect",false),new Field("sounds","Native sound engine",false));
    public static final List<String> DEFAULT_FIELDS=List.of("version","performance","memory","position","facing","dimension","biome","connection");
    public record Snapshot(Map<String,List<String>> values){
        public Snapshot{var safe=new LinkedHashMap<String,List<String>>();if(values!=null)for(var field:FIELDS){var rows=values.get(field.id);if(rows!=null)safe.put(field.id,rows.stream().filter(Objects::nonNull).limit(3).map(CompactDebugModel::clean).toList());}values=Collections.unmodifiableMap(safe);}
    }
    public record Privacy(boolean reducedDebug,boolean hideCoordinates,boolean hideServer){ }
    public record Layout(int x,int y,int width,int height,int rows,double scale){ }
    public record Animation(double alpha,double position){ }
    private CompactDebugModel(){ }
    public static List<String> fields(List<String> incoming){
        if(incoming==null)return new ArrayList<>(DEFAULT_FIELDS);var known=new HashSet<String>();for(var field:FIELDS)known.add(field.id);
        var result=new ArrayList<String>();for(var id:incoming.stream().limit(64).toList())if(id!=null&&known.contains(id)&&!result.contains(id))result.add(id);return result;
    }
    public static List<String> lines(Snapshot snapshot,List<String> selected,Privacy privacy,int maximum){
        int limit=Math.clamp(maximum,1,32);var result=new ArrayList<String>();boolean redacted=false;
        for(String id:fields(selected)){
            var field=FIELDS.stream().filter(value->value.id.equals(id)).findFirst().orElseThrow();
            if(field.location&&(privacy.reducedDebug||privacy.hideCoordinates)){
                if(!redacted){result.add(privacy.reducedDebug?"Location hidden · reduced debug info":"Location hidden · streamer privacy");redacted=true;}
            }else if(id.equals("connection")&&privacy.hideServer){result.add("Connection · private session");}
            else result.addAll(snapshot.values.getOrDefault(id,List.of(field.label+" · unavailable")));
            if(result.size()>=limit)break;
        }
        if(result.isEmpty())result.add("Choose fields in Client › Compact debug");
        return List.copyOf(result.subList(0,Math.min(limit,result.size())));
    }
    public static Layout layout(int screenWidth,int screenHeight,double requestedScale,boolean right,int requestedRows,boolean charts){
        return layout(screenWidth,screenHeight,requestedScale,right,requestedRows,charts,0);
    }
    /** The inset is in unscaled GUI pixels, independent of this card's scale. */
    public static Layout layout(int screenWidth,int screenHeight,double requestedScale,boolean right,int requestedRows,boolean charts,int topInset){
        double scale=Double.isFinite(requestedScale)?Math.clamp(requestedScale,.75,1.25):1;
        int logicalWidth=Math.max(0,(int)Math.floor(Math.max(0,screenWidth)/scale)),logicalHeight=Math.max(0,(int)Math.floor(Math.max(0,screenHeight)/scale));
        int reserved=(int)Math.ceil(Math.clamp(topInset,0,Math.max(0,screenHeight))/scale);
        int y=Math.min(Math.max(8,reserved),logicalHeight);
        int width=Math.max(0,Math.min(380,logicalWidth-16)),available=Math.max(0,logicalHeight-y-8-(charts?Math.min(110,logicalHeight/3):0));
        int rows=Math.max(0,Math.min(Math.clamp(requestedRows,0,32),Math.max(0,(available-56)/18)));
        int height=Math.min(available,56+rows*18),x=right?Math.max(0,logicalWidth-width-8):Math.min(8,logicalWidth);
        return new Layout(x,y,width,height,rows,scale);
    }
    public static double entrance(long elapsedNanos,boolean instant){if(instant)return 1;double t=Math.clamp(elapsedNanos/180_000_000.0,0,1);return 1-Math.pow(1-t,3);}
    public static Animation animation(long elapsedNanos,boolean instant,boolean alphaEnabled,boolean positionEnabled){double phase=entrance(elapsedNanos,instant);return new Animation(alphaEnabled?phase:1,positionEnabled?phase:1);}
    public static String clean(String value){if(value==null)return "";String normalized=value.replaceAll("[\\p{Cntrl}§]", " ").replaceAll("\\s+"," ").strip();return normalized.codePointCount(0,normalized.length())<=192?normalized:normalized.substring(0,normalized.offsetByCodePoints(0,190))+"…";}
}
