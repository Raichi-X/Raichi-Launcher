package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import in.raichi.client.network.SelectionPayload;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayNetworking;
import net.fabricmc.fabric.api.networking.v1.PayloadTypeRegistry;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

import java.lang.ref.WeakReference;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/** Render-only WorldEdit CUI integration with bounded optional selection history. */
public final class SelectionTools {
    public record Box(AABB bounds,int color,boolean selection) { }
    public record Line(Vec3 from,Vec3 to,AABB bounds,int color) { }
    private static final int MAX_HISTORY=8,MAX_RENDER_LINES=2048;
    private static boolean registered,external;
    private static WeakReference<Object> world=new WeakReference<>(null),connection=new WeakReference<>(null),dimension=new WeakReference<>(null);
    private static final SelectionGeometry geometry=new SelectionGeometry();
    private static final ArrayDeque<SelectionGeometry> history=new ArrayDeque<>();
    private static boolean handshake;
    private static long retry;
    private SelectionTools() { }

    public static void initialize(){
        external=FabricLoader.getInstance().getAllMods().stream().anyMatch(m->m.getMetadata().getId().replace("_","").replace("-","").startsWith("worldeditcui"));
        if(external)return;
        try{
            PayloadTypeRegistry.playS2C().register(SelectionPayload.TYPE,SelectionPayload.CODEC);
            PayloadTypeRegistry.playC2S().register(SelectionPayload.TYPE,SelectionPayload.CODEC);
            ClientPlayNetworking.registerGlobalReceiver(SelectionPayload.TYPE,(packet,ctx)->ctx.client().execute(()->accept(packet.message())));registered=true;
        }catch(IllegalArgumentException|IllegalStateException conflict){
            external=true;org.slf4j.LoggerFactory.getLogger("RaichiSelection").info("WorldEdit CUI channel is supplied by another provider; Raichi selection receiver is inactive");
        }
    }

    public static void tick(Minecraft mc){
        Object currentDimension=mc.level==null?null:mc.level.dimension();
        if(!Objects.equals(dimension.get(),currentDimension)){clear();dimension=new WeakReference<>(currentDimension);}
        if(world.get()!=mc.level){clear();world=new WeakReference<>(mc.level);}
        if(connection.get()!=mc.getConnection()){connection=new WeakReference<>(mc.getConnection());handshake=false;retry=0;clear();}
        if(!registered||mc.player==null||mc.getConnection()==null||!RaichiClient.effectiveEnabled("worldedit_cui")){
            if(!RaichiClient.effectiveEnabled("worldedit_cui"))clear();return;
        }
        long now=System.nanoTime();if(handshake||now<retry)return;retry=now+5_000_000_000L;
        if(ClientPlayNetworking.canSend(SelectionPayload.TYPE)){ClientPlayNetworking.send(new SelectionPayload("v|"+SelectionPayload.CURRENT_PROTOCOL_VERSION));handshake=true;}
    }

    public static void clear(){geometry.clear();history.clear();}
    public static void clearHistory(){history.clear();}
    public static int historyCount(){return history.size();}

    private static void accept(String text){
        var mc=Minecraft.getInstance();if(!RaichiClient.effectiveEnabled("worldedit_cui")||mc.level==null)return;
        if(world.get()!=mc.level){clear();world=new WeakReference<>(mc.level);}
        if(text!=null&&text.startsWith("s|")){
            String next=text.substring(2).split("\\|",2)[0];
            if(RaichiClient.CONFIG.selectionMultiEnabled&&!next.equals("none")&&geometry.supported()&&geometry.complete()){
                history.addFirst(geometry.snapshot());
                int limit=Math.clamp(RaichiClient.CONFIG.selectionHistoryLimit,1,MAX_HISTORY);
                while(history.size()>limit)history.removeLast();
            }else if(!RaichiClient.CONFIG.selectionMultiEnabled)history.clear();
        }
        geometry.accept(text);
    }

    public static String status(){
        if(external)return "Original WorldEdit CUI provider owns selections";
        if(!registered)return "Selection channel unavailable";
        if(geometry.shape().equals("none"))return "Waiting for WorldEdit selection";
        if(!geometry.supported())return "Unsupported selection extension · use its CUI provider";
        boolean ready=geometry.cuboid()!=null||!geometry.edges(curveSegments()).isEmpty();
        String retained=RaichiClient.CONFIG.selectionMultiEnabled?" · "+history.size()+" earlier":"";
        return "Server "+geometry.shape()+" selection · "+(ready?"ready":"waiting for points/bounds")+retained;
    }

    private static int curveSegments(){return RaichiClient.CONFIG.hudEffectsPerformanceMode?24:RaichiClient.CONFIG.selectionCurveSegments;}
    private static int color(int argb,double opacity){return ((int)Math.round(((argb>>>24)&255)*Math.clamp(opacity,0,1))<<24)|(argb&0xFFFFFF);}

    public static List<Line> lines(double x,double y,double z){
        var mc=Minecraft.getInstance();
        if(mc.level==null||world.get()!=mc.level||mc.options.hideGui||RaichiClient.CONFIG.cleanCapture||external||!RaichiClient.effectiveEnabled("worldedit_cui"))return List.of();
        var c=RaichiClient.CONFIG;double limit=c.selectionRenderDistance*c.selectionRenderDistance;Vec3 camera=new Vec3(x,y,z);
        var result=new ArrayList<Line>();int index=history.size();
        for(var previous:history){appendLines(result,previous,camera,limit,index--);if(result.size()>=MAX_RENDER_LINES)break;}
        if(result.size()<MAX_RENDER_LINES)appendLines(result,geometry,camera,limit,0);
        return List.copyOf(result);
    }
    private static void appendLines(List<Line> out,SelectionGeometry selection,Vec3 camera,double limit,int age){
        if(!selection.supported())return;
        double fade=age==0?1:Math.max(.22,1.0-age*.12);int tint=color(RaichiClient.CONFIG.selectionArgb,RaichiClient.CONFIG.selectionOpacity*fade);
        for(var edge:selection.edges(curveSegments())){
            if(out.size()>=MAX_RENDER_LINES)break;
            if(edge.bounds().distanceToSqr(camera)<=limit)out.add(new Line(edge.from(),edge.to(),edge.bounds(),tint));
        }
    }
    public static boolean selectionFillEnabled(){return RaichiClient.CONFIG.selectionFillEnabled;}
    public static int selectionFillColor(){var c=RaichiClient.CONFIG;return color(c.selectionFillArgb,c.selectionFillOpacity);}

    public static List<Box> boxes(double x,double y,double z){
        var mc=Minecraft.getInstance();if(mc.level==null||world.get()!=mc.level||mc.options.hideGui||RaichiClient.CONFIG.cleanCapture)return List.of();
        var c=RaichiClient.CONFIG;double limit=c.selectionRenderDistance*c.selectionRenderDistance;var camera=new Vec3(x,y,z);
        int pointLimit=c.hudEffectsPerformanceMode?8:32,boxLimit=c.hudEffectsPerformanceMode?16:72;
        var result=new ArrayList<Box>(Math.min(boxLimit,MAX_HISTORY*3));int age=history.size();
        if(RaichiClient.effectiveEnabled("worldedit_cui")&&!external){
            for(var previous:history){appendBoxes(result,previous,camera,limit,age--,pointLimit,boxLimit);if(result.size()>=boxLimit)break;}
            if(result.size()<boxLimit)appendBoxes(result,geometry,camera,limit,0,pointLimit,boxLimit);
        }
        int markerCount=0;
        if(RaichiClient.effectiveEnabled("world_markers"))for(var point:RaichiClient.WAYPOINTS.currentContext(mc)){
            if(markerCount>= (c.hudEffectsPerformanceMode?4:16)||result.size()>=boxLimit)break;
            if(new Vec3(point.x,point.y,point.z).distanceToSqr(camera)>limit)continue;
            result.add(new Box(new AABB(point.x-.25,point.y,point.z-.25,point.x+.25,point.y+1,point.z+.25),color(point.argb,c.selectionOpacity),false));markerCount++;
        }
        return List.copyOf(result);
    }
    private static void appendBoxes(List<Box> out,SelectionGeometry selection,Vec3 camera,double limit,int age,int pointLimit,int boxLimit){
        if(!selection.supported())return;double fade=age==0?1:Math.max(.22,1.0-age*.12);int tint=color(RaichiClient.CONFIG.selectionArgb,RaichiClient.CONFIG.selectionOpacity*fade);
        var box=selection.cuboid();if(box!=null&&box.distanceToSqr(camera)<=limit&&out.size()<boxLimit)out.add(new Box(box,tint,true));
        if(!RaichiClient.CONFIG.selectionShowPoints)return;
        int start=out.size();for(var point:selection.controlPoints()){
            if(out.size()-start>=pointLimit||out.size()>=boxLimit)break;
            if(point.distanceToSqr(camera)>limit)continue;
            out.add(new Box(new AABB(point.x-.12,point.y-.12,point.z-.12,point.x+.12,point.y+.12,point.z+.12),tint,false));
        }
    }
}
