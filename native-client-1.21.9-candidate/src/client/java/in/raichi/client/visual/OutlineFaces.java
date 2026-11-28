package in.raichi.client.visual;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.world.phys.shapes.VoxelShape;
/** A bounded translucent fill of the original selected shape; original edges remain owned. */
public final class OutlineFaces {
 private static final int[][] FACES={{0,1,3,2},{4,6,7,5},{0,4,5,1},{2,3,7,6},{0,2,6,4},{1,5,7,3}};
 private OutlineFaces() { }
 public static void draw(PoseStack.Pose pose,VertexConsumer out,VoxelShape shape,double dx,double dy,double dz,int color){
  int count=0;
  for(var box:shape.toAabbs()){
   if(count++>=128)break;
   for(int[] face:FACES)for(int v:face)out.addVertex(pose,(float)(dx+((v&4)==0?box.minX:box.maxX)),(float)(dy+((v&2)==0?box.minY:box.maxY)),(float)(dz+((v&1)==0?box.minZ:box.maxZ))).setColor(color);
  }
 }
}
