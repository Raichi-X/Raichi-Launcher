package in.raichi.client.tools;

import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import java.util.*;

/** Owned, bounded geometry for the public single-selection WorldEdit CUI protocol. */
public final class SelectionGeometry {
    public record Edge(Vec3 from,Vec3 to) {
        public AABB bounds(){return new AABB(from,to).inflate(.02);}
    }
    private static final Set<String> SHAPES=Set.of("cuboid","polygon2d","ellipsoid","cylinder","polyhedron");
    private static final int MAX_POINTS=256,MAX_FACES=256,MAX_EDGES=1024;
    private final NavigableMap<Integer,Vec3> points=new TreeMap<>();
    private final List<int[]> faces=new ArrayList<>();
    private String shape="none";
    private Vec3 center,radii;
    private Integer minY,maxY;
    private boolean dirty=true;
    private int cachedSegments=-1;
    private List<Edge> cached=List.of();

    public void clear(){shape="none";points.clear();faces.clear();center=null;radii=null;minY=null;maxY=null;dirty=true;cached=List.of();}
    public String shape(){return shape;}
    public boolean supported(){return SHAPES.contains(shape);}
    public boolean complete(){return cuboid()!=null||!edges(32).isEmpty();}
    /** Immutable-in-practice snapshot of a completed server CUI selection. */
    public SelectionGeometry snapshot(){
        var copy=new SelectionGeometry();copy.shape=shape;copy.points.putAll(points);
        for(int[] face:faces)copy.faces.add(face.clone());copy.center=center;copy.radii=radii;
        copy.minY=minY;copy.maxY=maxY;copy.dirty=true;return copy;
    }
    public void accept(String message){
        if(message==null||message.length()>4096)return;
        String[] p=message.split("\\|",-1);
        if(p.length<2||p.length>100)return;
        try {
            switch(p[0]) {
                case "s" -> {if(p.length==2){clear();shape=p[1];}}
                case "p" -> {
                    if(!shape.equals("cuboid")&&!shape.equals("polyhedron"))return;
                    if(p.length<5)return;int id=index(p[1]);
                    if(shape.equals("cuboid")&&id>1)return;
                    points.put(id,position(p[2],p[3],p[4]));dirty=true;
                }
                case "p2" -> {
                    if(!shape.equals("polygon2d")||p.length<4)return;
                    points.put(index(p[1]),position(p[2],"0",p[3]));dirty=true;
                }
                case "e" -> {
                    if(!shape.equals("ellipsoid")||p.length!=5)return;
                    int part=Integer.parseInt(p[1]);
                    if(part==0)center=position(p[2],p[3],p[4]);
                    else if(part==1)radii=radius(p[2],p[3],p[4]);else return;
                    dirty=true;
                }
                case "cyl" -> {
                    if(!shape.equals("cylinder")||p.length!=6)return;
                    Vec3 nextCenter=position(p[1],p[2],p[3]);Vec3 nextRadii=radius(p[4],"0",p[5]);
                    center=nextCenter;radii=nextRadii;dirty=true;
                }
                case "mm" -> {
                    if((!shape.equals("cylinder")&&!shape.equals("polygon2d"))||p.length!=3)return;
                    int low=Integer.parseInt(p[1]),high=Integer.parseInt(p[2]);
                    if(low>high||Math.abs((long)low)>4096||Math.abs((long)high)>4096)return;
                    minY=low;maxY=high;dirty=true;
                }
                case "poly" -> {
                    if(!shape.equals("polyhedron")||p.length<4||p.length>65||faces.size()>=MAX_FACES)return;
                    int[] face=new int[p.length-1];Set<Integer> unique=new HashSet<>();
                    for(int i=0;i<face.length;i++){face[i]=index(p[i+1]);if(!unique.add(face[i]))return;}
                    if(faces.stream().anyMatch(f->Arrays.equals(f,face)))return;
                    faces.add(face);dirty=true;
                }
                default -> { } // Multi-selection extensions remain with a full CUI provider.
            }
        } catch(IllegalArgumentException ignored){ }
    }
    public AABB cuboid(){
        if(!shape.equals("cuboid")||!points.containsKey(0)||!points.containsKey(1))return null;
        Vec3 a=points.get(0),b=points.get(1);
        return new AABB(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.min(a.z,b.z),Math.max(a.x,b.x)+1,Math.max(a.y,b.y)+1,Math.max(a.z,b.z)+1);
    }
    public List<Edge> edges(int requestedSegments){
        int segments=Math.max(16,Math.min(96,requestedSegments));
        if(!dirty&&segments==cachedSegments)return cached;
        List<Edge> out=new ArrayList<>();
        switch(shape) {
            case "polygon2d" -> polygon(out);
            case "ellipsoid" -> {
                if(center!=null&&radii!=null){Vec3 c=center.add(.5,.5,.5),r=radii.add(.5,.5,.5);
                    ring(out,c,r,0,segments);ring(out,c,r,1,segments);ring(out,c,r,2,segments);}
            }
            case "cylinder" -> {
                if(center!=null&&radii!=null){double low=minY==null?center.y:minY,high=maxY==null?center.y+1:maxY+1;
                    Vec3 bottom=new Vec3(center.x+.5,low,center.z+.5),top=new Vec3(center.x+.5,high,center.z+.5);
                    Vec3 r=new Vec3(radii.x+.5,0,radii.z+.5);
                    ring(out,bottom,r,0,segments);ring(out,top,r,0,segments);
                    for(int i=0;i<8;i++){double t=i*Math.PI/4;double dx=r.x*Math.cos(t),dz=r.z*Math.sin(t);
                        edge(out,bottom.add(dx,0,dz),top.add(dx,0,dz));}}
            }
            case "polyhedron" -> {
                Set<Long> seen=new HashSet<>();
                for(int[] face:faces)for(int i=0;i<face.length;i++){
                    int a=face[i],b=face[(i+1)%face.length];Vec3 from=points.get(a),to=points.get(b);
                    if(from==null||to==null)continue;
                    long key=((long)Math.min(a,b)<<32)|Math.max(a,b);
                    if(seen.add(key))edge(out,from.add(.5,.5,.5),to.add(.5,.5,.5));
                }
            }
            default -> { }
        }
        cached=List.copyOf(out);cachedSegments=segments;dirty=false;return cached;
    }
    public List<Vec3> controlPoints(){
        if(center!=null)return List.of(center.add(.5,.5,.5));
        return points.values().stream().limit(32).map(p->p.add(.5,shape.equals("polygon2d")?(minY==null?0:minY):.5,.5)).toList();
    }
    private void polygon(List<Edge> out){
        if(minY==null||maxY==null||points.size()<2)return;
        int last=points.lastKey();
        if(points.firstKey()!=0||points.size()!=last+1)return; // Do not connect across absent vertices.
        List<Vec3> ordered=new ArrayList<>(points.values());
        for(int i=0;i<ordered.size();i++){
            Vec3 a=ordered.get(i),b=ordered.get((i+1)%ordered.size());
            Vec3 lowA=new Vec3(a.x+.5,minY,a.z+.5),lowB=new Vec3(b.x+.5,minY,b.z+.5);
            Vec3 highA=new Vec3(a.x+.5,maxY+1,a.z+.5),highB=new Vec3(b.x+.5,maxY+1,b.z+.5);
            edge(out,lowA,lowB);edge(out,highA,highB);edge(out,lowA,highA);
        }
    }
    private static void ring(List<Edge> out,Vec3 center,Vec3 r,int plane,int segments){
        for(int i=0;i<segments;i++){
            double a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;
            edge(out,ringPoint(center,r,plane,a),ringPoint(center,r,plane,b));
        }
    }
    private static Vec3 ringPoint(Vec3 c,Vec3 r,int plane,double angle){
        double x=Math.cos(angle),y=Math.sin(angle);
        return switch(plane){case 1->c.add(r.x*x,r.y*y,0);case 2->c.add(0,r.y*x,r.z*y);default->c.add(r.x*x,0,r.z*y);};
    }
    private static void edge(List<Edge> out,Vec3 from,Vec3 to){if(out.size()<MAX_EDGES&&from.distanceToSqr(to)>1e-12)out.add(new Edge(from,to));}
    private static int index(String text){int n=Integer.parseInt(text);if(n<0||n>=MAX_POINTS)throw new IllegalArgumentException();return n;}
    private static Vec3 position(String x,String y,String z){
        double dx=number(x,30_000_000),dy=number(y,4096),dz=number(z,30_000_000);return new Vec3(dx,dy,dz);
    }
    private static Vec3 radius(String x,String y,String z){
        double dx=number(x,30_000_000),dy=number(y,4096),dz=number(z,30_000_000);
        if(dx<0||dy<0||dz<0)throw new IllegalArgumentException();return new Vec3(dx,dy,dz);
    }
    private static double number(String text,double max){double n=Double.parseDouble(text);if(!Double.isFinite(n)||Math.abs(n)>max)throw new IllegalArgumentException();return n;}
}
