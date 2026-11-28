package in.raichi.client.visual;
/** Explicit local item-model transform. Native use animations and interactions are retained. */
public final class ItemViewStyle {
    public boolean visible=true,left=true,right=true;
    public double scale=1,x=0,y=0,z=0,roll=0;
    public void normalize(){scale=finite(scale,.25,2,1);x=finite(x,-1.5,1.5,0);y=finite(y,-1.5,1.5,0);z=finite(z,-1.5,1.5,0);roll=finite(roll,-90,90,0);}
    private static double finite(double value,double low,double high,double fallback){return Double.isFinite(value)?Math.clamp(value,low,high):fallback;}
}
