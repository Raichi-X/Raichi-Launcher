package in.raichi.client.ui;

import in.raichi.client.RaichiClient;
import in.raichi.client.creator.RecordingBridge;
import in.raichi.client.cosmetic.Cosmetics;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.Font;
import java.util.List;

/** Recording and local cosmetic locker, sharing the Studio's native interaction system. */
final class CreatorPages {
    private CreatorPages(){ }
    static boolean handles(String page){return page.equals("Recording")||page.equals("Voice")||page.equals("Cosmetics");}
    static int build(StudioSectionScreen s,String page,int y){var c=RaichiClient.CONFIG;var mc=s.client();
        if(page.equals("Recording")){
            y=s.toggle("Replay Mod integration",()->c.replayIntegrationEnabled,()->c.replayIntegrationEnabled=!c.replayIntegrationEnabled,y);
            y=s.button(RecordingBridge::summary,()->{RecordingBridge.tick(mc);s.message(RecordingBridge.summary());},y);
            y=s.providerButton(()->"Start / stop · original Replay control",()->s.message(RecordingBridge.control(false)),RecordingBridge::controlsReady,y);
            y=s.providerButton(()->"Pause / resume · original Replay control",()->s.message(RecordingBridge.control(true)),RecordingBridge::controlsReady,y);
            y=s.textField("Event marker name",c.recordingMarkerName,80,v->c.recordingMarkerName=v,y);
            y=s.providerButton(()->"Add marker to active replay",()->s.message(RecordingBridge.marker(c.recordingMarkerName)),RecordingBridge::session,y);
            y=s.providerButton(()->"Replay viewer · load, rename, export",()->s.message(RecordingBridge.viewer()),RecordingBridge::available,y);
            y=s.providerButton(()->"Replay recording & render settings",()->s.message(RecordingBridge.settings(s)),RecordingBridge::available,y);
            y=s.button(()->"Open recording folder",()->net.minecraft.util.Util.getPlatform().openPath(RecordingBridge.folder()),y);
            y=s.button(()->"Native recording controls",()->{if(mc.player!=null)mc.setScreen(new net.minecraft.client.gui.screens.PauseScreen(true));else s.message("Join a world first");},y);
            y=s.toggle("Replay status widget",()->c.enabled("replay_status"),()->c.setEnabled("replay_status",!c.enabled("replay_status")),y);
            y=s.toggle("Streamer privacy",()->c.streamerMode,()->c.streamerMode=!c.streamerMode,y);
            y=s.toggle("Hide coordinates for streaming",()->c.hideCoordinatesInStreamer,()->c.hideCoordinatesInStreamer=!c.hideCoordinatesInStreamer,y);
            y=s.toggle("Hide server for streaming",()->c.hideServerInStreamer,()->c.hideServerInStreamer=!c.hideServerInStreamer,y);
            y=s.toggle("Clean capture · hide Raichi HUD",()->c.cleanCapture,()->c.cleanCapture=!c.cleanCapture,y);
            y=s.button(()->"Recording bindings",()->mc.setScreen(new StudioBindingsScreen(s)),y);
        }else if(page.equals("Voice")){
            y=s.toggle("Simple Voice Chat integration",()->c.voiceIntegrationEnabled,()->c.voiceIntegrationEnabled=!c.voiceIntegrationEnabled,y);
            y=s.button(()->RaichiClient.INTEGRATIONS.voiceSummary(),()->{RaichiClient.INTEGRATIONS.refresh();s.message(RaichiClient.INTEGRATIONS.voiceSummary());},y);
            y=s.providerButton(()->"Open original voice settings",()->{
                if(!RaichiClient.INTEGRATIONS.loaded("voicechat")){s.message("Install Simple Voice Chat for voice settings");return;}
                s.message(in.raichi.client.compat.ModMenuBridge.openConfiguration("voicechat",s));
            },()->c.voiceIntegrationEnabled&&RaichiClient.INTEGRATIONS.loaded("voicechat"),y);
            y=s.toggle("Voice status widget",()->c.enabled("voice_status"),()->c.setEnabled("voice_status",!c.enabled("voice_status")),y);
            y=s.button(()->"Voice widget appearance",()->mc.setScreen(new HudEditorScreen(s,"voice_status","Properties")),y);
            y=s.button(()->"Minecraft controls and microphone bindings",()->mc.setScreen(new net.minecraft.client.gui.screens.options.controls.KeyBindsScreen(s,mc.options)),y);
        }else{
            for(int slot=1;slot<=3;slot++){final int index=slot;
                y=s.button(()->"Save current appearance · Look "+index,()->s.message(in.raichi.client.cosmetic.CosmeticLooks.save(index)),y);
                y=s.providerButton(()->"Apply saved Look "+index,()->{s.message(in.raichi.client.cosmetic.CosmeticLooks.load(index));},()->in.raichi.client.cosmetic.CosmeticLooks.exists(index),y);
            }
            y=s.toggle("Local cosmetics enabled",()->c.enabled("cosmetics"),()->c.setEnabled("cosmetics",!c.enabled("cosmetics")),y);
            y=s.selector("Collection",Cosmetics.DESIGNS,()->c.cosmeticsDesign,CreatorPages::pretty,v->c.cosmeticsDesign=v,y);
            y=s.toggle("Cape",()->c.cosmeticsCape,()->c.cosmeticsCape=!c.cosmeticsCape,y);
            y=s.toggle("Replace your existing cape",()->c.cosmeticsReplaceCape,()->c.cosmeticsReplaceCape=!c.cosmeticsReplaceCape,y);
            y=s.toggle("Wings",()->c.cosmeticsWings,()->c.cosmeticsWings=!c.cosmeticsWings,y);
            y=s.selector("Headwear",Cosmetics.HEADS,()->c.cosmeticsHead,CreatorPages::pretty,v->c.cosmeticsHead=v,y);
            y=s.toggle("Backpack",()->c.cosmeticsBackpack,()->c.cosmeticsBackpack=!c.cosmeticsBackpack,y);
            y=s.toggle("Hide back attachments with elytra",()->c.cosmeticsHideWithElytra,()->c.cosmeticsHideWithElytra=!c.cosmeticsHideWithElytra,y);
            y=s.slider("Attachment size",.65,1.4,.05,c.cosmeticsScale,v->c.cosmeticsScale=v,v->Math.round(v*100)+"%",y);
            y=s.toggle("Animate wings",()->c.cosmeticsAnimate,()->c.cosmeticsAnimate=!c.cosmeticsAnimate,y);
            y=s.toggle("Render-only emotes",()->c.cosmeticsEmotes,()->c.cosmeticsEmotes=!c.cosmeticsEmotes,y);
            y=s.button(()->"Open emote wheel",()->mc.setScreen(new EmoteWheelScreen()),y);
            for(String emote:Cosmetics.EMOTES)y=s.button(()->"Play "+pretty(emote),()->s.message(Cosmetics.play(emote)),y);
            y=s.button(()->"Stop emote",()->{Cosmetics.stop();s.message("Emote stopped");},y);
            y=s.liveSlider("Preview rotation",-180,180,1,()->c.cosmeticsPreviewYaw,v->c.cosmeticsPreviewYaw=v,v->Math.round(v)+"°",y);
            y=s.liveSlider("Preview pitch",-35,35,1,()->c.cosmeticsPreviewPitch,v->c.cosmeticsPreviewPitch=v,v->Math.round(v)+"°",y);
            y=s.button(()->"Cosmetic and emote bindings",()->mc.setScreen(new StudioBindingsScreen(s)),y);
        }return y;
    }
    private static String pretty(String s){return s.charAt(0)+s.substring(1).toLowerCase(java.util.Locale.ROOT);}
    static void preview(GuiGraphics g,Font font,String page,int x,int y,int w,int h){
        if(page.equals("Cosmetics")&&net.minecraft.client.Minecraft.getInstance().player!=null){
            var mc=net.minecraft.client.Minecraft.getInstance();var renderer=mc.getEntityRenderDispatcher().getPlayerRenderer(mc.player);
            var state=renderer.createRenderState();renderer.extractRenderState(mc.player,state,mc.getDeltaTracker().getGameTimeDeltaPartialTick(false));
            state.bodyRot=0;state.yRot=0;state.xRot=0;state.nameTag=null;
            float size=Math.min(w/2.7f,h/2.4f);
            var c=RaichiClient.CONFIG;var rotation=new org.joml.Quaternionf().rotateZ((float)Math.PI).rotateY((float)Math.toRadians(c.cosmeticsPreviewYaw)).rotateX((float)Math.toRadians(c.cosmeticsPreviewPitch));
            g.submitEntityRenderState(state,size,new org.joml.Vector3f(0,mc.player.getBbHeight()/2,0),rotation,null,x,y,x+w,y+h-32);
            StudioText.center(g,font,"Drag to rotate · Local preview",x+w/2,y+h-20,StudioTheme.MUTED);return;
        }
        StudioIcons.draw(g,page,x+w/2-24,y+Math.max(0,h/4-48),48,StudioTheme.ACCENT);
        String[] lines=page.equals("Voice")?new String[]{"VOICE, YOUR WAY",RaichiClient.INTEGRATIONS.voiceSummary(),"Original microphone and networking","Settings remain with the installed mod"}:page.equals("Recording")?new String[]{"RECORDING, CONNECTED",RecordingBridge.summary(),"Original Replay recorder & exports","No hidden or automatic capture"}:new String[]{"YOUR COSMETIC LOCKER","Four original Raichi collections","Cape · wings · headwear · backpack","Join a world for the player preview"};
        for(int i=0;i<lines.length;i++)StudioText.center(g,font,StudioText.fit(font,lines[i],w,i==0),x+w/2,y+h/2+i*24,i==0?StudioTheme.TEXT:StudioTheme.MUTED);
    }
}
