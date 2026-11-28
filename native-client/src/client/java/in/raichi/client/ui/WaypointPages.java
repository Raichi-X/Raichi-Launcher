package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.SelectionTools;
import java.util.*;
/** Complete local waypoint editing, independently from server/world-edit actions. */
final class WaypointPages {
    private WaypointPages(){ }
    static int build(StudioSectionScreen s,String id,int y){var mc=s.client();var c=RaichiClient.CONFIG;
        if(id.equals("worldedit_cui")||id.equals("world_markers")){
            if(id.equals("worldedit_cui")){
                y=s.button(SelectionTools::status,()->s.message(SelectionTools.status()),y);
                y=s.toggle("Keep earlier server selections",()->c.selectionMultiEnabled,()->{c.selectionMultiEnabled=!c.selectionMultiEnabled;if(!c.selectionMultiEnabled)SelectionTools.clearHistory();},y);
                if(c.selectionMultiEnabled)y=s.slider("Previous selections",1,8,1,c.selectionHistoryLimit,v->c.selectionHistoryLimit=(int)v,v->Math.round(v)+" retained",y);
                if(SelectionTools.historyCount()>0)y=s.button(()->"Clear "+SelectionTools.historyCount()+" earlier selection(s)",()->{SelectionTools.clearHistory();s.message("Earlier selection history cleared");},y);
                y=s.globalColor("Selection outline",()->c.selectionArgb,v->c.selectionArgb=v,y);
                y=s.toggle("Selection control points",()->c.selectionShowPoints,()->c.selectionShowPoints=!c.selectionShowPoints,y);
                y=s.toggle("Fill selected cuboid",()->c.selectionFillEnabled,()->c.selectionFillEnabled=!c.selectionFillEnabled,y);
                y=s.globalColor("Cuboid fill color",()->c.selectionFillArgb,v->c.selectionFillArgb=v,y);
                y=s.slider("Cuboid fill opacity",.04,.45,.01,c.selectionFillOpacity,v->c.selectionFillOpacity=v,v->Math.round(v*100)+"%",y);
                y=s.slider("Curve detail",16,96,8,c.selectionCurveSegments,v->c.selectionCurveSegments=(int)v,v->Math.round(v)+" segments",y);
                y=s.button(()->"Clear local selection display",()->{SelectionTools.clear();s.message("Local selection display cleared; server selection unchanged");},y);
            }
            y=s.slider("Outline opacity",.1,1,.05,c.selectionOpacity,v->c.selectionOpacity=v,v->Math.round(v*100)+"%",y);
            y=s.slider("Visible distance",16,256,8,c.selectionRenderDistance,v->c.selectionRenderDistance=v,v->Math.round(v)+" blocks",y);
            y=s.button(()->"Edit saved waypoints",()->mc.setScreen(new StudioSectionScreen(s,"Waypoints","waypoints")),y);
            return y;
        }
        if(!id.equals("waypoints"))return y;
        var legacy=RaichiClient.WAYPOINTS.legacyContext(mc);
        if(!legacy.isEmpty())y=s.button(()->"Copy "+legacy.size()+" legacy waypoint(s) into this world/server",()->s.rebuildPage("Copied "+RaichiClient.WAYPOINTS.importLegacyContext(mc)+" waypoint(s); originals retained"),y);
        var points=RaichiClient.WAYPOINTS.editableContext(mc);var ids=points.stream().map(w->w.id).toList();
        y=s.button(()->"Save current position",()->{var point=RaichiClient.WAYPOINTS.addCurrent(mc,"");s.rebuildPage(point==null?"Join a world first":"Waypoint saved");},y);
        if(points.isEmpty())return s.button(()->"No saved waypoints in this world and dimension",()->s.message("Save a position here to begin"),y);
        if(!ids.contains(c.activeWaypointId))c.activeWaypointId=ids.get(0);
        y=s.selector("Selected waypoint",ids,()->c.activeWaypointId,value->points.stream().filter(w->value.equals(w.id)).findFirst().map(w->w.name+(w.enabled?"":" · hidden")).orElse("Waypoint"),value->{c.activeWaypointId=value;s.rebuildPage("");},y);
        var point=points.stream().filter(w->w.id.equals(c.activeWaypointId)).findFirst().orElse(points.get(0));
        y=s.textField("Waypoint name",point.name,32,v->{if(!v.isBlank())point.name=v.strip();},y);
        y=s.textField("X coordinate",format(point.x),32,v->position(v,-30_000_000,30_000_000,n->point.x=n),y);
        y=s.textField("Y coordinate",format(point.y),32,v->position(v,-4096,4096,n->point.y=n),y);
        y=s.textField("Z coordinate",format(point.z),32,v->position(v,-30_000_000,30_000_000,n->point.z=n),y);
        y=s.toggle("Show this waypoint",()->point.enabled,()->point.enabled=!point.enabled,y);
        y=s.globalColor("Waypoint color",()->point.argb,v->point.argb=v,y);
        y=s.toggle("Show coordinate line",()->c.waypointShowCoordinates,()->c.waypointShowCoordinates=!c.waypointShowCoordinates,y);
        y=s.toggle("Show direction",()->c.waypointShowDirection,()->c.waypointShowDirection=!c.waypointShowDirection,y);
        y=s.toggle("World marker outlines",()->c.enabled("world_markers"),()->c.setEnabled("world_markers",!c.enabled("world_markers")),y);
        y=s.button(()->"Open waypoint quick picker",()->mc.setScreen(new WaypointPickerScreen(s)),y);
        return y;
    }
    private static String format(double value){return String.format(Locale.ROOT,"%.2f",value);}
    private static void position(String text,double min,double max,java.util.function.DoubleConsumer setter){try{double value=Double.parseDouble(text);if(Double.isFinite(value)&&value>=min&&value<=max)setter.accept(value);}catch(NumberFormatException ignored){}}
}
