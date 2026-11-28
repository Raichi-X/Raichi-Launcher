package in.raichi.client.tools;

import in.raichi.client.RaichiClient;
import net.minecraft.client.gui.components.toasts.*;

/** Preferences surround native toast objects, preserving tokens, icons and updates. */
public final class ToastAppearance {
    private ToastAppearance(){}
    public static boolean enabled(){return RaichiClient.CONFIG!=null&&RaichiClient.presentationEnabled("toast_controls");}
    public static boolean allowed(Toast toast){
        if(!enabled())return true;
        var c=RaichiClient.CONFIG;
        if(toast instanceof AdvancementToast)return c.toastAdvancements;
        if(toast instanceof RecipeToast)return c.toastRecipes;
        if(toast instanceof TutorialToast)return c.toastTutorials;
        if(toast instanceof SystemToast)return c.toastSystem;
        if(toast instanceof NowPlayingToast)return c.toastMusic;
        return true;
    }
    public static boolean movable(Toast toast){return enabled()&&!(toast instanceof NowPlayingToast);}
    public static int animationMillis(){var c=RaichiClient.CONFIG;return c.reducedMotion||!c.toastPlayAnimation?1:ToastLayout.duration(c.toastAnimationMillis);}
    public static boolean sound(){return !enabled()||RaichiClient.CONFIG.toastSound;}
    public static ToastLayout.Anchor anchor(){return ToastLayout.anchor(RaichiClient.CONFIG.toastAnchor);}
    public static ToastLayout.Motion motion(){return ToastLayout.motion(RaichiClient.CONFIG.toastMotion);}
}
