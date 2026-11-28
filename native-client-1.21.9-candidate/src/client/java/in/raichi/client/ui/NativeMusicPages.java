package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import in.raichi.client.creator.NativeMusic;
final class NativeMusicPages {
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.toggle("Native music player",()->c.enabled("native_music"),()->{c.setEnabled("native_music",!c.enabled("native_music"));if(!c.enabled("native_music"))NativeMusic.stop();},y);
        var tracks=NativeMusic.tracks();if(!tracks.isEmpty()){if(!tracks.contains(c.nativeMusicTrack))c.nativeMusicTrack=tracks.get(0);y=s.selector("Installed music / local track",tracks,()->c.nativeMusicTrack,v->v.equals("raichi_local:local_track")?c.nativeMusicName:v.substring(v.indexOf(':')+1),v->c.nativeMusicTrack=v,y);}
        y=s.slider("Player volume",0,1,.02,c.nativeMusicVolume,v->c.nativeMusicVolume=v,v->Math.round(v*100)+"%",y);
        y=s.toggle("Loop on next Play",()->c.nativeMusicLoop,()->c.nativeMusicLoop=!c.nativeMusicLoop,y);
        y=s.button(()->"Play selected track",()->s.message(NativeMusic.play()?"Native playback requested":NativeMusic.status()),y);
        y=s.button(()->"Stop this music player",()->{NativeMusic.stop();s.message("Owned music stopped");},y);
        y=s.button(()->"Import local OGG file…",NativeMusic::chooseOgg,y);
        y=s.button(NativeMusic::status,()->s.message("Minecraft's Music category and master volume remain in control. Local files use a normal resource pack; no streaming catalog or account service."),y);
        y=s.toggle("Share position with local Mumble Link",()->c.enabled("positional_audio"),()->{c.setEnabled("positional_audio",!c.enabled("positional_audio"));if(!c.enabled("positional_audio"))in.raichi.client.creator.PositionalAudio.close();},y);
        y=s.textField("Local Mumble link name",c.mumbleLinkName,64,v->c.mumbleLinkName=v,y);
        y=s.button(in.raichi.client.creator.PositionalAudio::status,()->s.message("Open Mumble and enable its Link plugin. This shares only your local position and a hashed server/dimension context. Streamer coordinate privacy turns the link off. Voice and connections stay with Mumble."),y);
        return s.button(NativeMusic::positionalStatus,()->s.message("An installed Mumble Link provider owns its standard positional link. Status does not prove a voice connection."),y);
    }
}
