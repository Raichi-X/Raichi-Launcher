package in.raichi.client.ui;

/** View state survives Studio page changes, and resets on the next Studio visit. */
public final class StudioSession {
    private static long visit;
    private static String selectedWidget,query="",category="All";
    private static String moduleQuery="",moduleCategory="All";
    private StudioSession(){ }
    public static void begin(){visit++;selectedWidget=null;query="";category="All";moduleQuery="";moduleCategory="All";}
    public static long visit(){return visit;}
    public static String selectedWidget(){return selectedWidget;}
    public static void select(String value){selectedWidget=value;}
    public static String query(){return query;}
    public static void query(String value){query=value==null?"":value;}
    public static String category(){return category;}
    public static void category(String value){category=value==null?"All":value;}
    public static String moduleQuery(){return moduleQuery;}
    public static void moduleQuery(String value){moduleQuery=value==null?"":value;}
    public static String moduleCategory(){return moduleCategory;}
    public static void moduleCategory(String value){moduleCategory=value==null?"All":value;}
}
