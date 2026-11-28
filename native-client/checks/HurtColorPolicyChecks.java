import in.raichi.client.visual.HurtColorPolicy;
import java.util.Random;
public final class HurtColorPolicyChecks {
    private static int checks;
    private static void check(boolean value,String label){checks++;if(!value)throw new AssertionError(label);}
    public static void main(String[] args){
        check(HurtColorPolicy.tint(0xAB123456,0xFFFF0000,0)==0xAB123456,"zero keeps exact original");
        check(HurtColorPolicy.tint(0xAB123456,0xFFFFFFFF,1)==0xAB123456,"white preserves every original channel");
        check(HurtColorPolicy.tint(0xAB123456,0xFF000000,1)==0xAB000000,"full black retains original alpha");
        check(HurtColorPolicy.tint(0x80FFFFFF,0xFF0080FF,1)==0x800080FF,"chosen RGB does not replace original alpha");
        check(HurtColorPolicy.tint(0xAB123456,0xFF000000,Double.NaN)==0xAB123456,"nonfinite amount uses native original");
        var random=new Random(424412);
        for(int i=0;i<100000;i++){
            int original=random.nextInt(),chosen=random.nextInt();double amount=random.nextDouble()*3-1;
            int result=HurtColorPolicy.tint(original,chosen,amount);
            check((result>>>24)==(original>>>24),"original transparency preserved");
            for(int shift:new int[]{16,8,0})check((result>>>shift&255)<=(original>>>shift&255),"tint composes original channel");
            check(HurtColorPolicy.tint(original,chosen,0)==original,"zero identity random");
        }
        System.out.println("{\"status\":\"PASS\",\"checks\":"+checks+"}");
    }
}
