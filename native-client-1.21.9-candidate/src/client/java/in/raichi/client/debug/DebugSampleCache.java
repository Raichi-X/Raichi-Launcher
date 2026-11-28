package in.raichi.client.debug;

import java.util.List;
import java.util.Optional;

/** One in-flight integrated-server read, bound to an exact client world generation. */
public final class DebugSampleCache {
    public record Request(long generation,long sequence){ }
    public record Values(List<String> difficulty,List<String> spawn){
        public Values{difficulty=bounded(difficulty);spawn=bounded(spawn);}
        private static List<String> bounded(List<String> values){return values==null?List.of():values.stream().filter(java.util.Objects::nonNull).limit(3).map(CompactDebugModel::clean).toList();}
    }
    private Object world,server,dimension;private long generation,sequence,lastRequest,writtenAt;private boolean requested;
    private Request pending;private Values values;
    public synchronized void bind(Object currentWorld,Object currentServer,Object currentDimension){
        if(world==currentWorld&&server==currentServer&&java.util.Objects.equals(dimension,currentDimension))return;
        world=currentWorld;server=currentServer;dimension=currentDimension;generation++;pending=null;values=null;requested=false;writtenAt=0;
    }
    public synchronized Optional<Request> begin(long now){
        if(world==null||server==null||pending!=null||requested&&now>=lastRequest&&now-lastRequest<1_000)return Optional.empty();
        requested=true;lastRequest=now;pending=new Request(generation,++sequence);return Optional.of(pending);
    }
    public synchronized boolean publish(Request request,Values snapshot,long now){
        if(request==null||!request.equals(pending)||request.generation()!=generation)return false;
        pending=null;values=snapshot;writtenAt=now;return true;
    }
    public synchronized Optional<Values> current(long now){return values!=null&&now>=writtenAt&&now-writtenAt<=5_000?Optional.of(values):Optional.empty();}
}
