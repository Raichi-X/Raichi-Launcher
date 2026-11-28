package in.raichi.client.tools;
public final class TeamViewPolicy {
    private TeamViewPolicy(){ }
    public static String direction(double dx,double dz){if(!Double.isFinite(dx)||!Double.isFinite(dz))return "—";if(Math.hypot(dx,dz)<.01)return "Here";String[] headings={"S","SW","W","NW","N","NE","E","SE"};return headings[Math.floorMod((int)Math.round(Math.toDegrees(Math.atan2(-dx,dz))/45),8)];}
}
