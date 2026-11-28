package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
final class TeamViewPages {
    private TeamViewPages(){ }
    static int build(StudioSectionScreen s,int y){var c=RaichiClient.CONFIG;
        y=s.slider("Visible teammate range",4,64,1,c.teamViewDistance,v->c.teamViewDistance=v,v->Math.round(v)+" blocks",y);
        y=s.slider("Maximum teammates",1,8,1,c.teamViewLimit,v->c.teamViewLimit=(int)v,v->Math.round(v)+" players",y);
        y=s.toggle("Distance labels",()->c.teamViewShowDistance,()->c.teamViewShowDistance=!c.teamViewShowDistance,y);
        y=s.toggle("Direction labels",()->c.teamViewShowDirection,()->c.teamViewShowDirection=!c.teamViewShowDirection,y);
        y=s.toggle("Override native team color",()->c.teamViewOverrideColor,()->c.teamViewOverrideColor=!c.teamViewOverrideColor,y);
        y=s.globalColor("Team label color",()->c.teamViewArgb,v->c.teamViewArgb=v,y);
        y=s.toggle("Add distance to native visible nametags",()->c.teamViewNametags,()->c.teamViewNametags=!c.teamViewNametags,y);
        return y;
    }
}
