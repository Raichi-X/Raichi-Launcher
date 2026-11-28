import in.raichi.client.tools.RecoverySchedule;
import java.nio.file.Files;
import java.nio.file.Path;

public final class RecoveryScheduleChecks {
    private static int assertions;
    private static void check(boolean value,String message){assertions++;if(!value)throw new AssertionError(message);}
    public static void main(String[] args)throws Exception{
        for(double initial:new double[]{1,3,12,60})for(double increment:new double[]{0,2,30})for(double maximum:new double[]{1,15,120})for(int limit:new int[]{1,5,20}){
            var settings=new RecoverySchedule.Settings(initial,increment,maximum,limit);var schedule=new RecoverySchedule();long now=100_000;schedule.arm(now,settings);
            for(int attempt=0;attempt<limit;attempt++){
                long delay=Math.round(Math.min(Math.max(initial,maximum),initial+increment*attempt)*1000),due=now+delay;
                check(schedule.state()==RecoverySchedule.State.WAITING,"Failure schedules a visible waiting period");
                check(schedule.remainingSeconds(now)==(delay+999)/1000,"Countdown reflects the configured bounded delay");
                check(!schedule.claim(due-1),"A retry never starts early");check(schedule.claim(due),"A retry starts at its deadline");check(schedule.attempts()==attempt+1,"Each actual attempt is counted once");check(!schedule.claim(due+10000),"In-flight retries cannot duplicate connections");
                now=due+150;schedule.failed(now);
            }
            check(schedule.state()==RecoverySchedule.State.EXHAUSTED,"The configured attempt limit stops retrying");check(!schedule.claim(Long.MAX_VALUE),"An exhausted session never silently restarts");
        }
        var schedule=new RecoverySchedule();schedule.arm(0,new RecoverySchedule.Settings(3,2,30,5));schedule.requestNow(1);check(schedule.claim(1),"Explicit Retry now advances only the waiting attempt");schedule.stop();schedule.failed(100);check(schedule.state()==RecoverySchedule.State.STOPPED&&!schedule.claim(Long.MAX_VALUE),"Stop remains stopped after a late failure callback");schedule.success();check(schedule.state()==RecoverySchedule.State.IDLE&&schedule.attempts()==0,"Joining a world resets the retry session");
        schedule.arm(50,new RecoverySchedule.Settings(1,0,1,1));schedule.stop();schedule.requestNow(100);check(!schedule.claim(1000),"Retry now cannot re-arm a stopped session");
        var invalid=new RecoverySchedule.Settings(Double.NaN,Double.POSITIVE_INFINITY,-1,1000);check(invalid.initialSeconds()==3&&invalid.incrementSeconds()==2&&invalid.maximumSeconds()>=invalid.initialSeconds()&&invalid.maxAttempts()==20,"Corrupt settings normalize to finite bounded values");
        schedule.arm(Long.MAX_VALUE-100,new RecoverySchedule.Settings(60,30,120,20));check(schedule.remainingSeconds(Long.MAX_VALUE-100)==1&&!schedule.claim(Long.MAX_VALUE-1)&&schedule.claim(Long.MAX_VALUE),"Deadline overflow cannot wrap into an immediate retry");
        schedule.arm(-1000,new RecoverySchedule.Settings(1,0,1,1));check(schedule.remainingSeconds(-1000)==1&&schedule.claim(0),"A negative monotonic-clock origin remains valid");
        String report="{\"result\":\"PASS\",\"assertions\":"+assertions+",\"scope\":\"Pure reconnect schedule deadlines, bounded increments, attempt limits, Stop, late callbacks, explicit Retry and corrupt settings. No network or Minecraft calls.\"}";if(args.length>0)Files.writeString(Path.of(args[0]),report);System.out.println(report);
    }
}
