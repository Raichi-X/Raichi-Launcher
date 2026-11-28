import in.raichi.client.visual.VisibleItemPolicy;
import java.util.Random;

public final class VisibleItemPolicyChecks {
    private static int checks;
    private static void check(boolean v,String label){checks++;if(!v)throw new AssertionError(label);}
    public static void main(String[] args){
        var age=new VisibleItemPolicy();check(age.observe(2000,300).seenTicks()==0,"first visible observation begins at zero, not presumed spawn");
        var value=age.observe(2040,300);check(value.seenTicks()==40&&value.estimatedRemainingTicks()==5960,"estimate subtracts only elapsed observed client ticks");
        check(age.observe(2040,300).seenTicks()==40,"duplicate render frames do not age item");
        check(age.observe(100,300).seenTicks()==0,"backward entity tick resets observation epoch");
        check(age.observe(Integer.MAX_VALUE,300).estimatedRemainingTicks()==0,"old observed age cannot underflow estimate");
        check(age.observe(Integer.MIN_VALUE,300).seenTicks()==0,"int tick rollover is conservative reset");
        check(VisibleItemPolicy.duration(1220).equals("1:01")&&VisibleItemPolicy.duration(-10).equals("0:00"),"duration format nonnegative");
        check(VisibleItemPolicy.fade(10,32,24)==1,"no early distance fade");check(VisibleItemPolicy.fade(28,32,24)==.5,"linear distance fade");check(VisibleItemPolicy.fade(32,32,24)==0,"outside range hidden");
        check(VisibleItemPolicy.fade(Double.NaN,32,24)==0&&VisibleItemPolicy.fade(1,Double.NaN,24)==0,"invalid distances fail closed");
        check(VisibleItemPolicy.pulse(new VisibleItemPolicy.Age(21,10000),20,30,true,10,false)==1,"non-warning items remain steady");
        check(VisibleItemPolicy.pulse(new VisibleItemPolicy.Age(21,10),20,30,true,10,true)==1,"reduced motion suppresses pulse");
        var random=new Random(12222);
        for(int i=0;i<100000;i++){
            double distance=random.nextDouble()*100-10,range=random.nextDouble()*100-10,start=random.nextDouble()*120-10;
            double fade=VisibleItemPolicy.fade(distance,range,start);check(Double.isFinite(fade)&&fade>=0&&fade<=1,"fade finite bounded");
            double pulse=VisibleItemPolicy.pulse(new VisibleItemPolicy.Age(random.nextInt(100000),random.nextInt(24000)),random.nextInt(300)-50,random.nextInt(200)-50,random.nextBoolean(),random.nextInt(200)-50,false);
            check(Double.isFinite(pulse)&&pulse>=.45&&pulse<=1,"warning pulse finite and never fully removes item marker");
            var track=new VisibleItemPolicy();int first=random.nextInt();track.observe(first,random.nextInt(2000)-500);var sample=track.observe(first+random.nextInt(10000),random.nextInt(2000)-500);
            check(sample.seenTicks()>=0&&sample.estimatedRemainingTicks()>=0&&sample.estimatedRemainingTicks()<=24000,"corrupt settings and tick wrap bounded");
        }
        System.out.println("{\"status\":\"PASS\",\"checks\":"+checks+"}");
    }
}
