package work.verification;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.ToastAppearance;
import in.raichi.client.tools.RecoveryCoordinator;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.render.state.GuiRenderState;
import net.minecraft.client.gui.components.toasts.*;
import net.minecraft.network.chat.Component;
import net.minecraft.util.FormattedCharSequence;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import com.mojang.blaze3d.pipeline.RenderPipeline;
import java.util.List;
import java.util.function.BiConsumer;

/** Actual native toast render/update methods, with a recording graphics target. */
final class ToastSettingsChecks {
    static void verify(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        if(!java.nio.file.Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))||mc.getSingleplayerServer()==null)throw new AssertionError("Toast checks require the marked generated world");
        var c=RaichiClient.CONFIG;boolean enabled=c.enabled("toast_controls"),background=c.toastBackground,animation=c.toastPlayAnimation,reduced=c.reducedMotion,increasing=c.reconnectIncreasingDelay;double cycle=c.toastRecipeCycleMillis;
        try{
            c.modules.put("toast_controls",true);c.reducedMotion=false;c.toastPlayAnimation=false;
            check.accept(ToastAppearance.animationMillis()==1,"Toast animation can be disabled independently of saved slide timing");c.toastPlayAnimation=true;
            check.accept(ToastAppearance.animationMillis()==(int)Math.round(c.toastAnimationMillis),"Re-enabling toast animation restores its saved duration");
            c.reconnectIncreasingDelay=false;check.accept(RecoveryCoordinator.settings().incrementSeconds()==0,"Reconnect delay growth has an independent off switch");c.reconnectIncreasingDelay=true;check.accept(RecoveryCoordinator.settings().incrementSeconds()==c.reconnectIncrementSeconds,"Re-enabling reconnect growth retains the configured increment");
            var constructor=RecipeToast.class.getDeclaredConstructor();constructor.setAccessible(true);var recipe=constructor.newInstance();
            var methods=java.util.Arrays.stream(RecipeToast.class.getDeclaredMethods()).filter(method->!java.lang.reflect.Modifier.isStatic(method.getModifiers())&&method.getReturnType()==void.class&&java.util.Arrays.equals(method.getParameterTypes(),new Class<?>[]{ItemStack.class,ItemStack.class})).toList();if(methods.size()!=1)throw new AssertionError("Native recipe entry method is ambiguous");var add=methods.getFirst();add.setAccessible(true);
            for(var item:List.of(Items.OAK_PLANKS,Items.STONE,Items.DIAMOND))add.invoke(recipe,new ItemStack(Items.CRAFTING_TABLE),new ItemStack(item));
            var fields=java.util.Arrays.stream(RecipeToast.class.getDeclaredFields()).filter(field->!java.lang.reflect.Modifier.isStatic(field.getModifiers())&&field.getType()==int.class).toList();if(fields.size()!=1)throw new AssertionError("Native recipe index is ambiguous");var index=fields.getFirst();index.setAccessible(true);c.toastRecipeCycleMillis=200;recipe.update(mc.getToastManager(),0);recipe.update(mc.getToastManager(),250);check.accept(index.getInt(recipe)==1,"Recipe toast cycles its original entries at the selected independent interval");recipe.update(mc.getToastManager(),450);check.accept(index.getInt(recipe)==2,"Recipe icon cycling preserves the original entry order");c.modules.put("toast_controls",false);recipe.update(mc.getToastManager(),600);check.accept(index.getInt(recipe)==0,"Disabling toast preferences restores the original native recipe cycle");c.modules.put("toast_controls",true);
            var advancement=mc.getSingleplayerServer().getAdvancements().get(Identifier.withDefaultNamespace("story/mine_stone"));check.accept(advancement!=null,"Toast artwork test uses actual loaded vanilla advancement metadata");
            var toasts=List.<Toast>of(new SystemToast(new SystemToast.SystemToastId(),Component.literal("Frame test"),Component.literal("Original system text")),recipe,new TutorialToast(mc.font,TutorialToast.Icons.values()[0],Component.literal("Tutorial"),Component.literal("Original tutorial text"),false),new AdvancementToast(advancement));
            for(var toast:toasts){
                String kind=toast instanceof SystemToast?"SystemToast":toast instanceof RecipeToast?"RecipeToast":toast instanceof TutorialToast?"TutorialToast":"AdvancementToast";
                c.toastBackground=true;var visible=new Recording(mc);toast.render(visible,mc.font,1000);
                c.toastBackground=false;var hidden=new Recording(mc);toast.render(hidden,mc.font,1000);
                check.accept(visible.frames>0&&hidden.frames==0,"Native "+kind+" frame can be hidden independently");
                check.accept(hidden.text>0&&visible.text==hidden.text&&visible.artwork==hidden.artwork,"Native "+kind+" retains original text and artwork when its background is hidden");
            }
        }finally{c.modules.put("toast_controls",enabled);c.toastBackground=background;c.toastPlayAnimation=animation;c.reducedMotion=reduced;c.reconnectIncreasingDelay=increasing;c.toastRecipeCycleMillis=cycle;}
    }
    private static final class Recording extends GuiGraphics {
        int frames,text,artwork;
        Recording(Minecraft mc){super(mc,new GuiRenderState(),0,0);}
        @Override public void blitSprite(RenderPipeline pipeline,Identifier sprite,int x,int y,int w,int h){if(sprite.getNamespace().equals("minecraft")&&List.of("toast/system","toast/recipe","toast/tutorial","toast/advancement").contains(sprite.getPath()))frames++;else artwork++;}
        @Override public void drawString(Font font,Component message,int x,int y,int color,boolean shadow){text++;}
        @Override public void drawString(Font font,FormattedCharSequence message,int x,int y,int color,boolean shadow){text++;}
        @Override public void drawString(Font font,String message,int x,int y,int color,boolean shadow){text++;}
        @Override public void renderItem(ItemStack item,int x,int y){artwork++;}
        @Override public void renderFakeItem(ItemStack item,int x,int y){artwork++;}
    }
}
