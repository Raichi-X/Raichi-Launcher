import in.raichi.client.tools.TeamViewPolicy;
public final class TeamViewPolicyChecks {
    private static int checks;
    private static void check(boolean value,String label){checks++;if(!value)throw new AssertionError(label);}
    public static void main(String[] args){
        check(TeamViewPolicy.direction(0,0).equals("Here"),"coincident players");
        check(TeamViewPolicy.direction(Double.NaN,0).equals("—")&&TeamViewPolicy.direction(0,Double.POSITIVE_INFINITY).equals("—"),"invalid position");
        String[] headings={"S","SW","W","NW","N","NE","E","SE"};
        for(int i=0;i<8;i++)for(int radius=1;radius<=10000;radius++){
            double angle=Math.toRadians(i*45);check(TeamViewPolicy.direction(-Math.sin(angle)*radius,Math.cos(angle)*radius).equals(headings[i]),"all eight bearings retain scale independence");
        }
        System.out.println("{\"status\":\"PASS\",\"checks\":"+checks+"}");
    }
}
