package work.verification;

import com.google.gson.Gson;
import in.raichi.client.RaichiClient;
import in.raichi.client.config.ClientConfig;
import in.raichi.client.hud.*;
import in.raichi.client.ui.*;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.*;
import net.minecraft.resources.Identifier;
import java.nio.file.*;
import java.lang.reflect.Modifier;
import java.util.*;
import java.util.function.BiConsumer;

/** Real one-click input and rendered fallback/font checks, in the marked generated world only. */
final class VanillaAppearanceCapture {
    private static final Gson JSON=new Gson();private String saved;private ClientConfig owner;private boolean zoomDown;private int stage,ticks,captureWidth,captureHeight;private long fontCaptureAt;
    private final List<String> modules=List.of("zoom","sprint","inventory_tools","scoreboard","tab","crosshair","nametag","idle_hud","toast_controls","compact_debug");
    private static net.minecraft.client.KeyMapping zoomKey()throws Exception{var field=RaichiClient.class.getDeclaredField("zoomKey");field.setAccessible(true);return(net.minecraft.client.KeyMapping)field.get(null);}
    private void next(int value){stage=value;ticks=0;}
    boolean tick(Minecraft mc,BiConsumer<Boolean,String> check,BiConsumer<String,Runnable> capture)throws Exception{
        if(++ticks>400)throw new AssertionError("Vanilla appearance phase timed out: "+stage);var c=RaichiClient.CONFIG;
        switch(stage){
            case 0->{check.accept(Files.isRegularFile(mc.gameDirectory.toPath().resolve("RAICHI_DISPOSABLE_VERIFICATION"))&&mc.player!=null&&mc.hasSingleplayerServer(),"Vanilla UI verification is restricted to the marked generated world");owner=c;saved=JSON.toJson(c);zoomDown=zoomKey().isDown();c.vanillaLook=false;for(var id:modules)c.setEnabled(id,true);c.cleanCapture=false;c.save();mc.setScreen(new StudioHubScreen(null,"Client"));next(1);}
            case 1->{if(ticks<15)return false;check.accept(NativeUiActions.hasButton(mc,"Use vanilla UI"),"The primary client hub exposes a one-click vanilla UI control");var button=NativeUiActions.button(mc,"Use vanilla UI");check.accept(StudioText.fit(mc.font,button.getMessage().getString(),button.getWidth()-18,true).equals(button.getMessage().getString()),"Vanilla UI action text fits its real native button");NativeUiActions.press(mc,"Use vanilla UI");next(2);}
            case 2->{if(ticks<15)return false;check.accept(c.vanillaLook&&NativeUiActions.hasButton(mc,"Use Raichi UI"),"Actual pointer input switches presentation and exposes the return action");for(var id:modules)check.accept(c.enabled(id)&&RaichiClient.effectiveEnabled(id),"Vanilla UI retains the enabled client module: "+id);for(var id:List.of("scoreboard","tab","crosshair","nametag","idle_hud","toast_controls","compact_debug"))check.accept(!RaichiClient.presentationEnabled(id),"Vanilla UI releases the original presentation owner: "+id);
                check.accept(!NativeHudPresentation.active("scoreboard")&&!NativeHudPresentation.active("tab")&&!in.raichi.client.tools.ToastAppearance.enabled(),"Original HUD and toast callbacks regain their vanilla path");
                zoomKey().setDown(true);var requested=RaichiClient.class.getDeclaredMethod("zoomRequested",Minecraft.class);requested.setAccessible(true);check.accept((boolean)requested.invoke(null,mc),"A real held zoom binding still requests zoom in vanilla UI mode");zoomKey().setDown(zoomDown);
                var persisted=com.google.gson.JsonParser.parseString(Files.readString(mc.gameDirectory.toPath().resolve("config/raichi-client.json"))).getAsJsonObject();check.accept(persisted.get("vanillaLook").getAsBoolean()&&persisted.getAsJsonObject("modules").get("zoom").getAsBoolean(),"One-click vanilla presentation persists without disabling its module settings");
                capture.accept("vanilla-ui-switch-control.png",()->{mc.setScreen(null);next(3);});
            }
            case 3->{if(ticks<15)return false;capture.accept("vanilla-ui-original-game-hud.png",()->{mc.setScreen(new FontScreen());next(4);});}
            case 4->{if(ticks<25)return false;var screen=(FontScreen)mc.screen;check.accept(screen.nativeCalls>0&&screen.scopesEmpty,"Actual rendering executes the original title callback outside every Raichi HUD scope");var widths=new HashSet<Integer>();for(var family:HudAppearance.FAMILIES){if(family.equals("PIXEL"))continue;var p=new ClientConfig.HudPlacement();p.fontFamily=family;Set<Integer> weightWidths=new HashSet<>();for(var weight:List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD")){p.fontWeight=weight;var text=FontScreen.text(p,"Equipment 100% Wm");int w=mc.font.width(text);check.accept(w>30&&w<250,"The actual game measures bundled "+HudAppearance.familyName(family)+" "+weight+" glyphs");weightWidths.add(w);widths.add(w);}var resourceIds=new HashSet<String>();for(var requestedWeight:List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD")){p.fontWeight=requestedWeight;resourceIds.add(HudAppearance.font(p,false));}check.accept(resourceIds.size()==4,"Each static weight selects its own bundled font resource for "+HudAppearance.familyName(family));}check.accept(widths.size()>5,"The in-game font library uses distinct family and weight metrics");captureWidth=screen.width;captureHeight=screen.height;fontCaptureAt=System.currentTimeMillis();capture.accept("vanilla-ui-font-library.png",()->{mc.setScreen(new StudioHubScreen(null,"Client"));next(5);});}
            case 5->{if(ticks<15)return false;verifyRenderedWeights(mc,check);NativeUiActions.press(mc,"Use Raichi UI");next(6);}
            case 6->{if(ticks<15)return false;check.accept(!c.vanillaLook&&RaichiClient.presentationEnabled("crosshair")&&NativeHudPresentation.active("scoreboard"),"Actual return action restores Raichi presentation with the same enabled modules");capture.accept("vanilla-ui-raichi-restored.png",()->{try{restore(mc);next(7);}catch(Exception error){throw new RuntimeException(error);}});}
            case 7->{check.accept(JSON.toJson(RaichiClient.CONFIG).equals(saved),"Vanilla UI and font verification restore the exact original client configuration");Files.writeString(mc.gameDirectory.toPath().resolve("vanilla-appearance-verification.json"),"{\"result\":\"PASS\",\"scope\":\"Actual one-click native input, client module/binding persistence, original HUD callback render, family/weight glyph metrics and exact configuration restoration. No user game files or accounts.\"}");return true;}
        }return false;
    }
    void restore(Minecraft mc)throws Exception{if(saved==null)return;mc.setScreen(null);var original=JSON.fromJson(saved,ClientConfig.class);for(var field:ClientConfig.class.getFields())if(!Modifier.isStatic(field.getModifiers())&&!Modifier.isFinal(field.getModifiers()))field.set(owner,field.get(original));owner.refreshDefaults();owner.save();zoomKey().setDown(zoomDown);}
    private void verifyRenderedWeights(Minecraft mc,BiConsumer<Boolean,String> check)throws Exception{
        var file=mc.gameDirectory.toPath().resolve("screenshots/vanilla-ui-font-library.png");check.accept(Files.getLastModifiedTime(file).toMillis()>=fontCaptureAt-2000,"Font weight evidence comes from this run’s fresh framebuffer capture");var image=javax.imageio.ImageIO.read(file.toFile());double sx=image.getWidth()/(double)captureWidth,sy=image.getHeight()/(double)captureHeight;int row=0;var evidence=new LinkedHashMap<String,List<String>>();
        for(var family:HudAppearance.FAMILIES){if(family.equals("PIXEL"))continue;var hashes=new ArrayList<String>();for(int column=0;column<4;column++){int x=(int)Math.round((170+column*120)*sx),y=(int)Math.round((48+row*30)*sy),w=(int)Math.round(110*sx),h=(int)Math.round(22*sy);var digest=java.security.MessageDigest.getInstance("SHA-256");int ink=0;for(int py=y;py<y+h;py++)for(int px=x;px<x+w;px++){int value=image.getRGB(px,py);if((value&0xFFFFFF)!=0x11131A)ink++;digest.update((byte)(value>>16));digest.update((byte)(value>>8));digest.update((byte)value);}check.accept(ink>15,"Rendered "+HudAppearance.familyName(family)+" weight "+column+" contains actual glyph ink");hashes.add(java.util.HexFormat.of().formatHex(digest.digest()));}check.accept(new HashSet<>(hashes).size()==4,"Four real static weights render distinct glyph masks for "+HudAppearance.familyName(family));evidence.put(family,hashes);row++;}
        Files.writeString(mc.gameDirectory.toPath().resolve("rendered-font-weight-evidence.json"),JSON.toJson(evidence));
    }
    private static final class FontScreen extends Screen {
        int nativeCalls;boolean scopesEmpty=true;FontScreen(){super(Component.literal("Bundled Raichi font library"));}
        static Component text(ClientConfig.HudPlacement p,String text){return Component.literal(text).withStyle(style->style.withFont(new FontDescription.Resource(Identifier.fromNamespaceAndPath("raichi",HudAppearance.font(p,false)))));}
        @Override public void render(GuiGraphics g,int mx,int my,float dt){g.fill(0,0,width,height,0xFF11131A);g.drawString(font,"Raichi · bundled font families and real static weights",22,20,0xFFF2F4FA,false);int y=48;for(var family:HudAppearance.FAMILIES){if(family.equals("PIXEL"))continue;var p=new ClientConfig.HudPlacement();p.fontFamily=family;g.drawString(font,HudAppearance.familyName(family),22,y,0xFFB7B8C4,false);int x=170;for(var weight:List.of("REGULAR","MEDIUM","SEMIBOLD","BOLD")){p.fontWeight=weight;g.drawString(font,text(p,"Armor 100%"),x,y,0xFFF1EDFF,false);x+=120;}y+=30;}
            NativeHudPresentation.renderTitles(g,Component.literal("Native fallback"),null,()->{nativeCalls++;scopesEmpty&=NativeHudPresentation.scopeId().isEmpty();g.drawString(font,"Original native callback · no client transform",22,height-35,0xFF8BD5BA,false);});
        }
    }
}
