import in.raichi.client.debug.DebugSampleCache;
import java.util.*;
public final class DebugSampleCacheChecks {
    private static int checks;
    private static void check(boolean value){if(!value)throw new AssertionError("Debug cache assertion "+checks);checks++;}
    public static void main(String[] args){
        var cache=new DebugSampleCache();check(cache.begin(0).isEmpty());Object world=new Object(),server=new Object();cache.bind(world,server,"overworld");
        var request=cache.begin(0).orElseThrow();check(cache.begin(5000).isEmpty());
        var mutable=new ArrayList<>(List.of("one\nline","two","three","four"));var values=new DebugSampleCache.Values(mutable,List.of("spawn"));mutable.clear();check(values.difficulty().size()==3&&values.difficulty().getFirst().equals("one line"));
        check(cache.publish(request,values,10));check(cache.current(10).orElseThrow().equals(values));check(cache.current(9).isEmpty());check(cache.current(5010).isPresent());check(cache.current(5011).isEmpty());check(!cache.publish(request,values,20));
        check(cache.begin(999).isEmpty());var next=cache.begin(1000).orElseThrow();cache.bind(world,server,"nether");check(cache.current(1000).isEmpty());check(!cache.publish(next,values,1100));
        var dimension=cache.begin(1100).orElseThrow();cache.bind(new Object(),server,"nether");check(!cache.publish(dimension,values,1101));
        var changedWorld=cache.begin(1101).orElseThrow();cache.bind(world,new Object(),"nether");check(!cache.publish(changedWorld,values,1102));
        var detached=cache.begin(1102).orElseThrow();cache.bind(null,null,null);check(!cache.publish(detached,values,1103));check(cache.current(1103).isEmpty()&&cache.begin(1103).isEmpty());
        cache.bind(world,server,"overworld");var bound=cache.begin(1200).orElseThrow();cache.bind(world,server,new String("overworld"));check(cache.publish(bound,values,1201));
        try{values.difficulty().add("changed");throw new AssertionError("Mutable cache rows");}catch(UnsupportedOperationException expected){checks++;}
        check(new DebugSampleCache.Values(null,null).spawn().isEmpty());
        System.out.println("{\"result\":\"PASS\",\"checks\":"+checks+",\"scope\":\"One in-flight sampled server read, immutable bounded rows, expiry and exact world/server/dimension generation isolation\"}");
    }
}
