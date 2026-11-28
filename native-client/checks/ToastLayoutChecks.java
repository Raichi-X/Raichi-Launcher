import in.raichi.client.tools.ToastLayout;
import java.util.BitSet;
public final class ToastLayoutChecks {
    private static int count;
    private static void check(boolean value){if(!value)throw new AssertionError("Toast layout assertion "+count);count++;}
    public static void main(String[] args){
        check(ToastLayout.anchor(null)==ToastLayout.Anchor.TOP_RIGHT);check(ToastLayout.anchor("invalid")==ToastLayout.Anchor.TOP_RIGHT);
        check(ToastLayout.duration(Double.NaN)==600);check(ToastLayout.duration(0)==1);check(ToastLayout.duration(2000)==1200);
        check(ToastLayout.multiplier(Double.POSITIVE_INFINITY)==1);check(ToastLayout.multiplier(0)==.25);check(ToastLayout.multiplier(9)==4);
        for(var anchor:ToastLayout.Anchor.values())for(int width:new int[]{100,160,250})for(int margin:new int[]{0,8,32}){
            float old=-1;
            for(int time=0;time<=1200;time++){
                float p=ToastLayout.portion(time,600,true,true);check(p>=0&&p<=1&&p>=old);old=p;
                check(Math.abs(p+ToastLayout.portion(time,600,false,true)-1)<.00001);
                float x=ToastLayout.x(anchor,800,width,p,margin);check(Float.isFinite(x));
            }
            check(ToastLayout.y(anchor,450,64,0,margin)>=0);
            float x=ToastLayout.x(anchor,800,width,1,margin);check(x>=0&&x+width<=800);
        }
        for(int bits=0;bits<32;bits++)for(int required=1;required<=5;required++)for(int budget=1;budget<=5;budget++){
            var occupied=BitSet.valueOf(new long[]{bits});int slot=ToastLayout.availableSlot(occupied,required,budget);
            if(slot>=0){check(slot+required<=Math.max(required,budget));for(int i=slot;i<slot+required;i++)check(!occupied.get(i));}
            else {boolean fits=false;for(int i=0;i+required<=Math.max(required,budget);i++){boolean free=true;for(int j=i;j<i+required;j++)free&=!occupied.get(j);fits|=free;}check(!fits);}
            check(occupied.equals(BitSet.valueOf(new long[]{bits})));
        }
        check(ToastLayout.availableSlot(new BitSet(),6,5)==-1);check(ToastLayout.portion(-100,600,true,true)==0);
        check(ToastLayout.motion(null)==ToastLayout.Motion.SIDE);check(ToastLayout.motion("unknown")==ToastLayout.Motion.SIDE);
        for(var anchor:ToastLayout.Anchor.values())for(var motion:ToastLayout.Motion.values()){
            float target=ToastLayout.y(anchor,450,32,0,8),prior=ToastLayout.y(anchor,450,32,0,8,0,motion);
            for(int i=0;i<=100;i++){float p=i/100f,x=ToastLayout.x(anchor,800,160,p,8,motion),y=ToastLayout.y(anchor,450,32,0,8,p,motion);check(Float.isFinite(x)&&Float.isFinite(y));if(motion==ToastLayout.Motion.FROM_TOP)check(y>=prior);if(motion==ToastLayout.Motion.FROM_BOTTOM)check(y<=prior);prior=y;}
            check(ToastLayout.y(anchor,450,32,0,8,1,motion)==target);check(ToastLayout.x(anchor,800,160,1,8,motion)==ToastLayout.x(anchor,800,160,1,8));
        }
        System.out.println("{\"result\":\"PASS\",\"checks\":"+count+",\"scope\":\"Native-toast anchors, bounded timing, monotonic easing, slot ownership, tall-toast admission and invalid inputs\"}");
    }
}
