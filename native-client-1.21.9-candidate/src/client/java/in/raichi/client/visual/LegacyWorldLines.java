package in.raichi.client.visual;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.ShapeRenderer;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/** Depth-tested outlines on the 1.21.10 render types that preceded Gizmos. */
public final class LegacyWorldLines {
    private static final int[][] BOX_STRIPS={{0,1,2,3,0,4,5,6,7,4},{1,5},{2,6},{3,7}};
    private LegacyWorldLines() {}

    public static void line(PoseStack poses,MultiBufferSource.BufferSource buffers,Vec3 from,Vec3 to,Vec3 origin,int color,double width){
        if((color>>>24)==0)return;
        var type=lineType(width);
        var consumer=buffers.getBuffer(type);
        var matrix=poses.last().pose();
        consumer.addVertex(matrix,(float)(from.x-origin.x),(float)(from.y-origin.y),(float)(from.z-origin.z)).setColor(color);
        consumer.addVertex(matrix,(float)(to.x-origin.x),(float)(to.y-origin.y),(float)(to.z-origin.z)).setColor(color);
        buffers.endBatch(type);
    }

    public static void box(PoseStack poses,MultiBufferSource.BufferSource buffers,AABB box,Vec3 origin,int color,double width,int fill){
        float x0=(float)(box.minX-origin.x),y0=(float)(box.minY-origin.y),z0=(float)(box.minZ-origin.z);
        float x1=(float)(box.maxX-origin.x),y1=(float)(box.maxY-origin.y),z1=(float)(box.maxZ-origin.z);
        if((fill>>>24)!=0){
            var type=RenderType.debugFilledBox();
            ShapeRenderer.addChainedFilledBoxVertices(poses,buffers.getBuffer(type),x0,y0,z0,x1,y1,z1,
                channel(fill,16),channel(fill,8),channel(fill,0),channel(fill,24));
            buffers.endBatch(type);
        }
        if((color>>>24)==0)return;
        var type=lineType(width);
        var matrix=poses.last().pose();
        for(int[] strip:BOX_STRIPS){
            var consumer=buffers.getBuffer(type);
            for(int corner:strip){
                boolean right=corner==1||corner==2||corner==5||corner==6;
                boolean rear=corner==2||corner==3||corner==6||corner==7;
                consumer.addVertex(matrix,right?x1:x0,corner<4?y0:y1,rear?z1:z0).setColor(color);
            }
            // Strip batches must end here to avoid connecting unrelated edges.
            buffers.endBatch(type);
        }
    }

    private static RenderType lineType(double width){return RenderType.debugLineStrip(Math.round(Math.clamp(width,.1,8)*10)/10d);}
    private static float channel(int color,int shift){return ((color>>>shift)&255)/255f;}
}
