package work.verification;

import in.raichi.client.ui.TitlePlayerWidget;
import java.nio.file.Files;
import java.util.function.BiConsumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.network.chat.Component;

public final class TitlePreviewChecks {
    private static Integer renderX,renderY;
    private record Submitted(float headYaw,float headPitch,float bodyYaw,float cameraPitch,int x0,int y0,int x1,int y1){ }
    private static Submitted submitted;
    public static int renderX(int original){return renderX==null?original:renderX;}
    public static int renderY(int original){return renderY==null?original:renderY;}
    static void clear(){renderX=null;renderY=null;submitted=null;}
    public static void submitted(PlayerModel model,float rotationX,float rotationY,int x0,int y0,int x1,int y1){
        if(renderX==null||!(Minecraft.getInstance().screen instanceof TitleScreen screen))return;
        if(screen.children().stream().noneMatch(child->child instanceof TitlePlayerWidget w&&bounds(w).getX()==x0&&bounds(w).getY()==y0&&bounds(w).getRight()==x1&&bounds(w).getBottom()==y1))return;
        submitted=new Submitted(model.head.yRot,model.head.xRot,rotationY,rotationX,x0,y0,x1,y1);
    }
    private TitlePreviewChecks(){ }
    private static AbstractWidget bounds(TitlePlayerWidget value){return value;}
    static void pointer(Minecraft mc,boolean left){
        if(!Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION")))throw new IllegalStateException("Title pointer fixture is disposable only");
        var preview=mc.screen.children().stream().filter(c->c instanceof TitlePlayerWidget).map(c->(TitlePlayerWidget)c).findFirst().orElseThrow();
        double x=Math.clamp(bounds(preview).getX()+bounds(preview).getWidth()/2.0+(left?-220:100),20,mc.screen.width-20);
        double y=left?bounds(preview).getY():Math.min(mc.screen.height-20,bounds(preview).getBottom()+50);
        var window=mc.getWindow();
        try{
            // Route a native move only inside this disposable Minecraft instance.
            // No OS cursor relocation or interaction with another app is performed.
            for(int i=0;i<2;i++)((work.verification.mixin.MouseHandlerInputAccess)mc.mouseHandler).raichi$fixtureMove(window.handle(),x*window.getScreenWidth()/mc.screen.width,y*window.getScreenHeight()/mc.screen.height);
            if(Math.abs(mc.mouseHandler.getScaledXPos(window)-x)>1.01||Math.abs(mc.mouseHandler.getScaledYPos(window)-y)>1.01)throw new AssertionError("Native title pointer did not reach its requested game coordinates");
            // Replay that verified input at this widget's render boundary so
            // unrelated real PC pointer events cannot race its eased pose.
            renderX=(int)x;renderY=(int)y;
        }catch(RuntimeException error){throw new IllegalStateException(error);}
    }
    static void verify(Minecraft mc,String file,BiConsumer<Boolean,String> check){
        var preview=mc.screen.children().stream().filter(c->c instanceof TitlePlayerWidget).map(c->(TitlePlayerWidget)c).findFirst().orElseThrow();
        var widgets=mc.screen.children().stream().filter(c->c instanceof AbstractWidget).map(c->(AbstractWidget)c).toList();
        var single=widgets.stream().filter(w->w.getMessage().getString().equals(Component.translatable("menu.singleplayer").getString())).findFirst().orElseThrow();
        var quit=widgets.stream().filter(w->w.getMessage().getString().equals(Component.translatable("menu.quit").getString())).findFirst().orElseThrow();
        check.accept(bounds(preview).getY()>single.getY()&&bounds(preview).getY()<=single.getY()+4,"Title model starts just below the Singleplayer top edge");
        check.accept(bounds(preview).getBottom()<quit.getBottom()&&bounds(preview).getBottom()>=quit.getBottom()-5,"Title model feet sit just above the Quit bottom edge");
        check.accept(bounds(preview).getHeight()>=quit.getBottom()-single.getY()-8,"Title player uses the enlarged complete menu span");
        var pose=preview.pose();
        check.accept(pose!=null&&Float.isFinite(pose.headYaw())&&Float.isFinite(pose.headPitch()),"Actual title model renderer receives a finite cursor pose");
        if(file.contains("cursor-left")||file.contains("cursor-right")){
            check.accept(submitted!=null,"Native skin submission records the actual title model head/body transforms");
            var ray=TitleFacingProjection.project(submitted.headYaw,submitted.headPitch,submitted.bodyYaw,submitted.cameraPitch);
            double dx=renderX-(bounds(preview).getX()+bounds(preview).getWidth()/2.0),dy=renderY-(bounds(preview).getY()+bounds(preview).getHeight()*.17);
            check.accept(dx*ray.x()>0,"Actual native projected head front faces toward the verified horizontal pointer (screen ray="+ray.x()+", dx="+dx+")");
            check.accept(dy*ray.verticalAttention()>0,"Actual native projected head front follows the verified vertical pointer after camera pitch (screen ray="+ray.verticalAttention()+", dy="+dy+")");
            check.accept(Math.abs(Math.toDegrees(submitted.headYaw)+pose.headYaw())<.001&&Math.abs(submitted.bodyYaw-pose.bodyYaw())<.001,"Direction assertion observes the exact model angles and body yaw submitted by the actual title widget");
        }
    }
}

