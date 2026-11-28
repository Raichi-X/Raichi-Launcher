import in.raichi.client.training.JumpTrainingModel;
import in.raichi.client.training.AutoPerspectivePolicy;
import java.util.Random;

/** Deterministic client-observation and camera ownership checks, no game data. */
public final class MovementTrainingChecks {
    private static int checks;
    private static void check(boolean value,String what){checks++;if(!value)throw new AssertionError(what);}
    private static void sample(JumpTrainingModel m,Object c,boolean jump){m.sample(c,true,jump,.5,5);}
    public static void main(String[] args){
        Object c=new Object();var m=new JumpTrainingModel();
        m.hit(false,5);check(m.stats().hits()==0,"inactive hits ignored");
        m.start(c);sample(m,c,true);m.hit(false,5);
        check(m.stats().onTick()==1&&m.stats().paired()==1,"same observed tick");
        sample(m,c,false);sample(m,c,true);sample(m,c,false);m.hit(true,5);
        check(m.history().getLast().errorTicks()==-1&&m.stats().early()==1&&m.stats().falling()==1,"early jump and falling hit");
        sample(m,c,false);m.hit(false,5);sample(m,c,false);sample(m,c,true);
        check(m.history().getLast().errorTicks()==2&&m.stats().late()==1,"late jump");
        m.hit(false,5);for(int i=0;i<6;i++)sample(m,c,false);
        check(m.stats().missed()==1,"one jump cannot match two hits");
        check(m.stats().hits()==4&&m.stats().paired()==3&&m.stats().meanAbsoluteError()==1,"aggregate statistics");
        check(m.feedback(1)!=null,"recent feedback");sample(m,c,false);sample(m,c,false);check(m.feedback(1)==null,"feedback expires");
        m.hit(false,5);m.pause();check(m.stats().missed()==2&&!m.running(),"pause finalizes pending once");m.pause();check(m.stats().missed()==2,"pause idempotent");
        m.start(c);sample(m,c,true);m.sample(c,false,true,.5,5);sample(m,c,true);m.hit(false,5);m.pause();
        check(m.history().getLast().timing()==JumpTrainingModel.Timing.NO_JUMP,"held input across suspended context isn't an edge");
        m.start(c);sample(m,c,true);Object d=new Object();m.sample(d,true,true,.5,5);check(!m.running()&&m.trace().isEmpty(),"dimension context pauses and clears trace");
        m.start(d);m.clear();check(m.stats().hits()==0&&m.history().isEmpty()&&m.trace().isEmpty()&&m.feedback(20)==null,"explicit reset clears only model");
        m.sample(d,true,false,Double.NaN,5);m.sample(d,true,false,9,5);m.sample(d,true,false,-1,5);m.sample(d,true,false,Double.POSITIVE_INFINITY,5);
        check(m.trace().stream().allMatch(p->Double.isNaN(p.height())),"unknown and outside measured range remain gaps");
        for(int i=0;i<150;i++)m.sample(d,true,false,.75,5);check(m.trace().size()==120,"trace bounded to120");
        for(int i=0;i<80;i++){sample(m,d,false);sample(m,d,true);m.hit(false,5);}check(m.history().size()==32,"hit history bounded to32");
        check(m.stats().streak()==80&&m.stats().best()==80,"on-tick streak and best");m.hit(false,5);m.pause();check(m.stats().streak()==0&&m.stats().best()==80,"miss ends streak");
        var random=new Random(938822);m.clear();m.start(d);
        for(int i=0;i<100000;i++){
            boolean hit=random.nextInt(17)==0;m.sample(d,true,random.nextBoolean(),random.nextInt(12),random.nextInt(50)-10);if(hit)m.hit(random.nextBoolean(),random.nextInt(50)-10);
            var s=m.stats();check(s.paired()==s.early()+s.onTick()+s.late(),"paired partition");check(s.paired()+s.missed()<=s.hits()&&s.hits()-s.paired()-s.missed()<=1,"at most one pending hit");
            check(m.history().size()<=32&&m.trace().size()<=120,"random bounds");check(s.paired()==0?Double.isNaN(s.meanAbsoluteError()):s.meanAbsoluteError()>=0&&s.meanAbsoluteError()<=20,"mean from bounded paired errors");
        }
        var p=new AutoPerspectivePolicy();check(p.update(c,"FIRST_PERSON",false,"THIRD_PERSON_BACK")==null,"camera initialize");
        check("THIRD_PERSON_BACK".equals(p.update(c,"FIRST_PERSON",true,"THIRD_PERSON_BACK")),"camera explicit trigger");
        check(p.update(c,"THIRD_PERSON_BACK",true,"THIRD_PERSON_BACK")==null,"no repeated camera write");
        check("FIRST_PERSON".equals(p.update(c,"THIRD_PERSON_BACK",false,"THIRD_PERSON_BACK")),"restore owned camera");
        p.update(c,"FIRST_PERSON",true,"THIRD_PERSON_BACK");
        check(p.update(c,"THIRD_PERSON_FRONT",true,"THIRD_PERSON_BACK")==null&&!p.ownsCamera(),"manual camera wins");
        check(p.update(c,"THIRD_PERSON_FRONT",true,"THIRD_PERSON_BACK")==null,"no camera fight while activity continues");
        check(p.update(c,"THIRD_PERSON_FRONT",false,"THIRD_PERSON_BACK")==null,"manual camera not restored over");
        check("THIRD_PERSON_BACK".equals(p.update(c,"THIRD_PERSON_FRONT",true,"THIRD_PERSON_BACK")),"new activity can reclaim");
        check("THIRD_PERSON_FRONT".equals(p.update(d,"THIRD_PERSON_BACK",false,"THIRD_PERSON_BACK")),"context restores exact former view");
        p.update(d,"FIRST_PERSON",true,"THIRD_PERSON_BACK");check("THIRD_PERSON_FRONT".equals(p.update(d,"THIRD_PERSON_BACK",true,"THIRD_PERSON_FRONT")),"target setting changes owned view");
        check("FIRST_PERSON".equals(p.update(d,"THIRD_PERSON_FRONT",false,"THIRD_PERSON_FRONT")),"target changes retain original");
        for(int i=0;i<10000;i++){p.update(c,"FIRST_PERSON",false,"THIRD_PERSON_BACK");check("THIRD_PERSON_BACK".equals(p.update(c,"FIRST_PERSON",true,"THIRD_PERSON_BACK")),"repeated enter");check("FIRST_PERSON".equals(p.update(c,"THIRD_PERSON_BACK",false,"THIRD_PERSON_BACK")),"repeated restore");}
        System.out.println("{\"status\":\"PASS\",\"checks\":"+checks+"}");
    }
}
