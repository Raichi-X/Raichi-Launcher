package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.tools.LogCareManager;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.screens.ConfirmScreen;
import net.minecraft.network.chat.Component;
import java.util.List;

/** A maintenance page with three focused sections and actual reviewed counts. */
final class LogCarePages {
    private static String selected="";
    private LogCarePages(){ }
    static int build(StudioSectionScreen screen,String tab,int y){var c=RaichiClient.CONFIG;var mc=screen.client();Runnable refresh=()->{if(mc.screen==screen)screen.rebuildPage("");};
        if(tab.equals("Settings")){
            y=screen.toggle("Automatic archive care · off by default",()->c.enabled("log_care"),()->c.setEnabled("log_care",!c.enabled("log_care")),y);
            y=screen.selector("Archive age unit",List.of("DAYS","WEEKS"),()->c.logCareUnit,v->v.equals("WEEKS")?"Weeks":"Days",v->c.logCareUnit=v,y);
            y=screen.slider("Keep archives newer than",1,365,1,c.logCareAge,v->c.logCareAge=(int)v,v->age((int)v,c.logCareUnit),y);
            y=screen.slider("Always retain newest archives",1,1000,1,c.logCareMinimum,v->c.logCareMinimum=(int)v,v->archives((int)v),y);
            y=screen.toggle("Notify after successful moves or restores",()->c.logCareNotify,()->c.logCareNotify=!c.logCareNotify,y);
            y=screen.button(()->"Automatic care archives · never deletes",()->screen.message("Archival moves old closed logs to game-local recovery and retains disk usage. To free space, select a verified owned Recovery entry and explicitly confirm Remove. Original logs are never permanently removed by automatic care."),y);
            y=screen.button(()->"Latest, debug and crash files stay intact",()->screen.message("Only dated YYYY-MM-DD-N.log.gz archives are considered. Linked, changing, unsupported and unreadable files stay in place. Worlds, configs and crash reports are outside the scan."),y);
        }else if(tab.equals("Review")){
            y=screen.availableButton(()->LogCareManager.busy()?"Working…":"Review archived logs",()->LogCareManager.review(mc,refresh),()->!LogCareManager.busy(),y);
            y=screen.availableButton(()->"Move reviewed archives to recovery",()->LogCareManager.archive(mc,refresh),LogCareManager::canArchive,y);
            var reviewed=LogCareManager.review();
            if(reviewed!=null){
                y=screen.button(()->reviewed.entries().size()+" eligible · "+reviewed.archives()+" verified · "+reviewed.skipped()+" preserved",()->screen.message("Your newest minimum remains in logs. Review expires after ten minutes; settings changes require a new review. A two-second stability interval precedes moves."),y);
                for(var row:reviewed.entries())y=screen.button(()->row.name()+" · "+size(row.bytes()),()->screen.message("Reviewed archive · "+row.name()+" · "+size(row.bytes())+". Use the explicit move action above to place reviewed archives in recovery."),y);
            }else y=screen.button(()->"Choose Review to inspect this game's archives",()->screen.message("Review reads filenames, identity and a two-byte gzip header. It never displays or uploads log contents."),y);
        }else{
            y=screen.availableButton(()->LogCareManager.busy()?"Working…":"Review recovery files",()->LogCareManager.reviewRecovery(mc,refresh),()->!LogCareManager.busy(),y);
            var recovery=LogCareManager.recovery();if(recovery!=null){
                y=screen.button(()->recovery.entries().size()+" available · "+recovery.skipped()+" preserved",()->screen.message("Select an archive. Restore keeps it under its original filename; Remove requires a separate irreversible confirmation and verified Raichi ownership."),y);
                var chosen=recovery.entries().stream().filter(row->row.name().equals(selected)).findFirst().orElse(null);
                if(chosen!=null){
                    y=screen.button(()->"Selected · "+chosen.name().substring(34)+" · "+chosen.bytes()+" bytes",()->screen.message(chosen.name().substring(34)+" · "+chosen.bytes()+" bytes"),y);
                    y=screen.availableButton(()->"Restore selected archive",()->LogCareManager.restore(mc,chosen.name(),refresh),()->!LogCareManager.busy(),y);
                    y=screen.availableButton(()->"Remove selected archive…",()->LogCareManager.reviewRemoval(mc,chosen.name(),reviewed->{
                        if(mc.screen!=screen){LogCareManager.cancelRemoval(reviewed.ticket());return;}
                        var confirm=new ConfirmScreen(yes->{mc.setScreen(screen);LogCareManager.completeRemoval(mc,reviewed.ticket(),yes,refresh);},Component.literal("Permanently remove this archive?"),Component.literal(reviewed.name()+"\n"+reviewed.bytes()+" bytes\n\nThis removes only this recovery copy and cannot be undone. It will no longer be available to restore."),Component.literal("Remove permanently"),Component.literal("Cancel"));
                        mc.setScreen(confirm);confirm.setDelay(20);
                    },refresh),()->!LogCareManager.busy()&&recovery.removable().contains(chosen.name()),y);
                    if(!recovery.removable().contains(chosen.name()))y=screen.button(()->"Restore-only · ownership was not verified",()->screen.message("Legacy archives and files without a verified Raichi receipt can be restored. Permanent removal is disabled to preserve unknown data."),y);
                }else y=screen.button(()->"Select an archive to see its actions",()->screen.message("Choose a filename below. Every permanent removal has its own exact filename/byte-count confirmation."),y);
                for(var row:recovery.entries().stream().limit(64).toList())y=screen.availableButton(()->"Select "+row.name().substring(34)+" · "+size(row.bytes()),()->{selected=row.name();screen.rebuildPage("");},()->!LogCareManager.busy(),y);
                if(recovery.entries().size()>64)y=screen.button(()->"First 64 shown · remaining entries follow restores",()->screen.message("Restore an entry and the list refreshes. Recovery is bounded to 1,024 files; manage older recovery files manually when that limit is reached."),y);
            }else y=screen.button(()->"Recovery stays inside this game's logs folder",()->screen.message("Review recovery to select an archive. Restore is reversible; permanent removal always needs its own confirmation."),y);
        }return y;
    }
    private static String size(long bytes){return bytes<1024?bytes+" B":bytes<1024*1024?String.format(java.util.Locale.ROOT,"%.1f KB",bytes/1024d):String.format(java.util.Locale.ROOT,"%.1f MB",bytes/(1024d*1024));}
    private static String archives(int count){return count+(count==1?" archive":" archives");}
    private static String age(int count,String unit){String name="WEEKS".equals(unit)?"week":"day";return count+" "+name+(count==1?"":"s");}
    private static void summaryRow(GuiGraphics g,Font font,String label,String value,int x,int y,int w){
        StudioText.draw(g,font,StudioText.fit(font,label,Math.max(0,w/2-6),false),x,y,StudioTheme.MUTED,false);
        String fitted=StudioText.fit(font,value,Math.max(0,w/2-6),true);StudioText.draw(g,font,fitted,x+w-font.width(StudioText.component(fitted,true)),y,StudioTheme.TEXT,true);
    }
    static void preview(GuiGraphics g,Font font,int x,int y,int w,int h){
        var c=RaichiClient.CONFIG;int left=x+8,available=Math.max(0,w-16),top=y+12;
        summaryRow(g,font,"Automatic archival",c.enabled("log_care")?"On":"Off",left,top,available);
        if(h>120)summaryRow(g,font,"Age threshold",age(c.logCareAge,c.logCareUnit),left,top+30,available);
        if(h>150)summaryRow(g,font,"Retain newest",archives(c.logCareMinimum),left,top+60,available);
        if(h>230){
            StudioText.rounded(g,left,top+91,available,1,0,StudioTheme.STROKE);var reviewed=LogCareManager.recovery();
            summaryRow(g,font,"Recovery review",reviewed==null?"Not reviewed":archives(reviewed.entries().size()),left,top+110,available);
            if(reviewed!=null&&h>270)summaryRow(g,font,"Verified removal",archives(reviewed.removable().size()),left,top+140,available);
        }
        if(h>300)StudioText.draw(g,font,StudioText.fit(font,"Permanent removal needs confirmation.",available,false),left,y+h-76,StudioTheme.MUTED,false);
        if(h>80){String status=LogCareManager.status();var split=font.split(StudioText.component(status,false),Math.max(20,w-16));int statusTop=y+h-Math.min(54,split.size()*12);for(var line:split.stream().limit(4).toList()){g.drawString(font,line,x+8,statusTop,StudioTheme.FAINT,false);statusTop+=12;}}
    }
}

