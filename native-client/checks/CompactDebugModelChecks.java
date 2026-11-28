import in.raichi.client.debug.CompactDebugModel;
import java.util.*;
import java.nio.file.*;

public final class CompactDebugModelChecks {
    private static int assertions;
    private static void check(boolean value,String message){assertions++;if(!value)throw new AssertionError(message);}
    public static void main(String[] args)throws Exception{
        check(CompactDebugModel.fields(null).equals(CompactDebugModel.DEFAULT_FIELDS),"Absent field preferences receive readable defaults");
        check(CompactDebugModel.fields(List.of()).isEmpty(),"An explicitly empty selection remains empty");
        check(CompactDebugModel.fields(Arrays.asList("java","position","java",null,"unknown","connection")).equals(List.of("java","position","connection")),"Selected field order is retained and null, unknown and duplicate IDs are removed");
        var incoming=new ArrayList<String>(Collections.nCopies(10000,"unknown"));incoming.add("position");check(CompactDebugModel.fields(incoming).isEmpty(),"Malformed field lists have a bounded inspection limit");
        var values=new LinkedHashMap<String,List<String>>();for(var field:CompactDebugModel.FIELDS)values.put(field.id(),List.of((field.location()?"LOCATION_SECRET ":field.id().equals("connection")?"SERVER_SECRET ":"PUBLIC ")+field.id()));
        values.put("unexpected",List.of("UNSUPPORTED_REMOTE_VALUE"));var snapshot=new CompactDebugModel.Snapshot(values);
        check(snapshot.values().size()==CompactDebugModel.FIELDS.size()&&!snapshot.values().containsKey("unexpected"),"Snapshots accept every declared field and refuse unknown data");
        for(boolean reduced:new boolean[]{false,true})for(boolean coordinates:new boolean[]{false,true})for(boolean server:new boolean[]{false,true}){
            var lines=CompactDebugModel.lines(snapshot,CompactDebugModel.FIELDS.stream().map(CompactDebugModel.Field::id).toList(),new CompactDebugModel.Privacy(reduced,coordinates,server),32);String all=String.join("|",lines);
            check(all.contains("LOCATION_SECRET")==!(reduced||coordinates),"Reduced debug and streamer privacy hide every location field");
            check(all.contains("SERVER_SECRET")==!server,"Server privacy hides the connection field immediately");
            check(lines.stream().filter(value->value.startsWith("Location hidden")).count()==((reduced||coordinates)?1:0),"Several location selections produce only one quiet privacy notice");
            check(!all.contains("UNSUPPORTED_REMOTE_VALUE"),"Unsupported data never reaches display rows");
        }
        check(CompactDebugModel.lines(snapshot,List.of(),new CompactDebugModel.Privacy(false,false,false),32).getFirst().startsWith("Choose fields"),"Empty panels explain where to choose fields");
        check(CompactDebugModel.lines(snapshot,CompactDebugModel.DEFAULT_FIELDS,new CompactDebugModel.Privacy(false,false,false),1).size()==1,"Display row caps clip a multi-field selection");
        var rawRows=new ArrayList<>(List.of("a\nb\t§c","second","third","fourth"));var rawMap=new HashMap<String,List<String>>();rawMap.put("version",rawRows);var stable=new CompactDebugModel.Snapshot(rawMap);rawRows.clear();rawMap.clear();
        check(stable.values().get("version").size()==3&&stable.values().get("version").getFirst().equals("a b c"),"Rows are copied, cleaned and capped before publishing");
        try{stable.values().put("java",List.of("modified"));throw new AssertionError("Snapshot map was mutable");}catch(UnsupportedOperationException expected){assertions++;}
        try{stable.values().get("version").add("modified");throw new AssertionError("Snapshot rows were mutable");}catch(UnsupportedOperationException expected){assertions++;}
        String emoji="😀".repeat(1000);String clean=CompactDebugModel.clean(emoji);check(clean.codePointCount(0,clean.length())<=192&&!Character.isHighSurrogate(clean.charAt(clean.length()-2)),"Long Unicode values are bounded without a split surrogate");
        check(CompactDebugModel.clean(null).isEmpty(),"Missing strings become empty labels");
        for(int width:new int[]{0,40,80,320,480,960,1280,1920})for(int height:new int[]{0,40,60,240,540,1080})for(double scale:new double[]{Double.NaN,-1,.75,1,1.25,100})for(boolean right:new boolean[]{false,true})for(boolean charts:new boolean[]{false,true})for(int rows:new int[]{0,1,8,32,100}){
            var box=CompactDebugModel.layout(width,height,scale,right,rows,charts);
            check(box.scale()>=.75&&box.scale()<=1.25,"Panel scale is finite and bounded");
            check(box.width()>=0&&box.height()>=0&&box.rows()>=0&&box.rows()<=32,"All panel dimensions and row limits remain nonnegative and bounded");
            check((box.x()+box.width())*box.scale()<=width+.001&&(box.y()+box.height())*box.scale()<=height+.001,"Left and right panels stay inside every tested viewport");
            if(box.rows()>0)check(box.height()>=56+box.rows()*18,"Header, complete text rows and footer have independent space");
        }
        for(boolean alpha:new boolean[]{false,true})for(boolean position:new boolean[]{false,true})for(boolean instant:new boolean[]{false,true}){
            var start=CompactDebugModel.animation(0,instant,alpha,position);var middle=CompactDebugModel.animation(90_000_000,instant,alpha,position);var end=CompactDebugModel.animation(180_000_000,instant,alpha,position);
            check((instant||!alpha)?start.alpha()==1:start.alpha()==0,"Opacity animation has an independent gate");check((instant||!position)?start.position()==1:start.position()==0,"Position animation has an independent gate");check(middle.alpha()>=start.alpha()&&middle.position()>=start.position()&&end.alpha()==1&&end.position()==1,"Independent animation components settle monotonically");
        }
        for(long elapsed:new long[]{Long.MIN_VALUE,-1,0,30_000_000,90_000_000,180_000_000,Long.MAX_VALUE}){
            double fade=CompactDebugModel.entrance(elapsed,false);check(Double.isFinite(fade)&&fade>=0&&fade<=1,"Entrance animation never overshoots");check(CompactDebugModel.entrance(elapsed,true)==1,"Reduced motion and performance mode bypass the entrance");
        }
        check(CompactDebugModel.entrance(0,false)==0&&CompactDebugModel.entrance(180_000_000,false)==1,"Entrance starts and finishes at exact bounds");
        String report="{\"result\":\"PASS\",\"assertions\":"+assertions+",\"scope\":\"Pure compact-debug field selection, immutable bounded rows, reduced-debug/streamer privacy, Unicode safety, viewport geometry and reduced-motion animation. No Minecraft, network or user data.\"}";
        if(args.length>0)Files.writeString(Path.of(args[0]),report);System.out.println(report);
    }
}
