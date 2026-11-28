package in.raichi.client.ui;
import in.raichi.client.RaichiClient;
import in.raichi.client.tools.PackOrganizer;
import java.util.*;
/** Dedicated remaining local presentation pages, sharing Studio fields and input behavior. */
final class OwnedToolPages {
    private static String packId="",profile="",profileName="",itemStyleId="GLOBAL";
    private OwnedToolPages(){ }
    static int build(StudioSectionScreen s,String id,int y){var c=RaichiClient.CONFIG;var mc=s.client();switch(id){
        case "held_items"->{
            var ids=new ArrayList<String>();ids.add("GLOBAL");
            var held=mc.player;
            if(held!=null){for(var stack:List.of(held.getMainHandItem(),held.getOffhandItem()))if(!stack.isEmpty()){String key=net.minecraft.core.registries.BuiltInRegistries.ITEM.getKey(stack.getItem()).toString();if(!ids.contains(key))ids.add(key);}}
            c.heldItemOverrides.keySet().stream().sorted().forEach(key->{if(!ids.contains(key))ids.add(key);});
            if(!ids.contains(itemStyleId))itemStyleId="GLOBAL";
            y=s.selector("Appearance target",ids,()->itemStyleId,v->v.equals("GLOBAL")?"All first-person items":v,v->{itemStyleId=v;s.rebuildPage("");},y);
            if(!itemStyleId.equals("GLOBAL")&&!c.heldItemOverrides.containsKey(itemStyleId)){
                return s.button(()->"Create independent style for selected item",()->{if(c.heldItemOverrides.size()>=64){s.message("64 item styles saved; remove one first");return;}c.heldItemOverrides.put(itemStyleId,new in.raichi.client.visual.ItemViewStyle());s.rebuildPage("Independent item style created");},y);
            }
            var style=itemStyleId.equals("GLOBAL")?c.heldItemStyle:c.heldItemOverrides.get(itemStyleId);
            y=s.toggle("Visible first-person item",()->style.visible,()->style.visible=!style.visible,y);
            y=s.toggle("Left-hand item model",()->style.left,()->style.left=!style.left,y);
            y=s.toggle("Right-hand item model",()->style.right,()->style.right=!style.right,y);
            y=s.slider("Model size",.25,2,.05,style.scale,v->style.scale=v,v->Math.round(v*100)+"%",y);
            y=s.slider("Horizontal placement",-1.5,1.5,.05,style.x,v->style.x=v,v->String.format(Locale.ROOT,"%.2f",v),y);
            y=s.slider("Vertical placement",-1.5,1.5,.05,style.y,v->style.y=v,v->String.format(Locale.ROOT,"%.2f",v),y);
            y=s.slider("Depth placement",-1.5,1.5,.05,style.z,v->style.z=v,v->String.format(Locale.ROOT,"%.2f",v),y);
            y=s.slider("Model rotation",-90,90,1,style.roll,v->style.roll=v,v->Math.round(v)+" degrees",y);
            y=s.button(()->itemStyleId.equals("GLOBAL")?"Restore native held-item style":"Remove independent style",()->{if(itemStyleId.equals("GLOBAL"))c.heldItemStyle=new in.raichi.client.visual.ItemViewStyle();else c.heldItemOverrides.remove(itemStyleId);s.rebuildPage("Item appearance restored");},y);
        }
        case "shields"->{
            y=s.toggle("Show first-person shield",()->c.shieldVisible,()->c.shieldVisible=!c.shieldVisible,y);
            y=s.toggle("Left-hand shield",()->c.shieldLeft,()->c.shieldLeft=!c.shieldLeft,y);
            y=s.toggle("Right-hand shield",()->c.shieldRight,()->c.shieldRight=!c.shieldRight,y);
            y=s.toggle("Only while blocking",()->c.shieldBlockingOnly,()->c.shieldBlockingOnly=!c.shieldBlockingOnly,y);
            y=s.slider("Model size",.25,1.5,.05,c.shieldScale,v->c.shieldScale=v,v->Math.round(v*100)+"%",y);
            y=s.slider("Horizontal offset",-1.5,1.5,.05,c.shieldOffsetX,v->c.shieldOffsetX=v,v->String.format(Locale.ROOT,"%.2f",v),y);
            y=s.slider("Vertical offset",-1.5,1.5,.05,c.shieldOffsetY,v->c.shieldOffsetY=v,v->String.format(Locale.ROOT,"%.2f",v),y);
            y=s.slider("Depth offset",-1.5,1.5,.05,c.shieldOffsetZ,v->c.shieldOffsetZ=v,v->String.format(Locale.ROOT,"%.2f",v),y);
            y=s.slider("Shield rotation",-45,45,1,c.shieldRoll,v->c.shieldRoll=v,v->Math.round(v)+" degrees",y);
            y=s.button(()->"Restore native shield presentation",()->{c.shieldScale=1;c.shieldOffsetX=0;c.shieldOffsetY=0;c.shieldOffsetZ=0;c.shieldRoll=0;c.shieldVisible=true;c.shieldLeft=true;c.shieldRight=true;c.shieldBlockingOnly=false;s.rebuildPage("Shield presentation restored");},y);
        }
        case "glint"->{
            y=s.toggle("Enchantment glint on item layers",()->c.glintVisible,()->c.glintVisible=!c.glintVisible,y);
            y=s.liveSlider("Minecraft glint strength",0,1,.01,()->mc.options.glintStrength().get(),v->{mc.options.glintStrength().set(v);mc.options.save();},v->Math.round(v*100)+"%",y);
            y=s.liveSlider("Minecraft glint speed",0,1,.01,()->mc.options.glintSpeed().get(),v->{mc.options.glintSpeed().set(v);mc.options.save();},v->Math.round(v*100)+"%",y);
            y=s.button(()->"Glint textures · native resource packs",()->openPacks(s),y);
        }
        case "pack_organizer"->{
            y=s.textField("Filter available packs · name, ID or description",c.packSearch,128,v->c.packSearch=v,y);
            y=s.selector("Available pack order",List.of("ORIGINAL","TITLE","ID"),()->c.packSort,v->v.charAt(0)+v.substring(1).toLowerCase(Locale.ROOT),v->c.packSort=v,y);
            var packs=new ArrayList<>(mc.getResourcePackRepository().getAvailableIds());Collections.sort(packs);if(!packs.isEmpty()){
                if(!packs.contains(packId))packId=packs.get(0);
                y=s.selector("Favorite pack",packs,()->packId,v->{var pack=mc.getResourcePackRepository().getPack(v);return pack==null?v:pack.getTitle().getString();},v->{packId=v;s.rebuildPage("");},y);
                y=s.button(()->(PackOrganizer.favorites().contains(packId)?"Unpin":"Pin")+" selected pack",()->{PackOrganizer.favorite(packId);s.rebuildPage("Pack favorite updated");},y);
            }
            y=s.button(()->"Open Minecraft pack selector",()->openPacks(s),y);
            y=s.textField("New pack profile name",profileName,48,v->profileName=v,y);
            y=s.button(()->"Save current pack order",()->{String result=PackOrganizer.save(profileName);s.rebuildPage(result);},y);
            var profiles=new ArrayList<>(c.packLayouts.keySet());if(!profiles.isEmpty()){
                if(!profiles.contains(profile))profile=profiles.get(0);
                y=s.selector("Saved pack profile",profiles,()->profile,v->v,v->{profile=v;s.rebuildPage("");},y);
                y=s.button(()->"Review saved order in Minecraft",()->{String result=PackOrganizer.stage(profile);if(result.startsWith("Pack order ready"))openPacks(s);else s.message(result);},y);
                y=s.button(()->"Remove selected pack profile",()->{c.packLayouts.remove(profile);s.rebuildPage("Pack profile removed");},y);
            }
        }
        case "name_privacy"->{
            y=s.textField("Your local display alias",c.privacyAlias,32,v->c.privacyAlias=v,y);
            y=s.toggle("Hide your name",()->c.privacyOwn,()->c.privacyOwn=!c.privacyOwn,y);
            y=s.toggle("Hide other player names",()->c.privacyOthers,()->c.privacyOthers=!c.privacyOthers,y);
            y=s.toggle("Apply to player list",()->c.privacyTab,()->c.privacyTab=!c.privacyTab,y);
            y=s.toggle("Apply to nametags",()->c.privacyNametags,()->c.privacyNametags=!c.privacyNametags,y);
        }
    }return y;}
    private static void openPacks(StudioSectionScreen s){var mc=s.client();mc.setScreen(new net.minecraft.client.gui.screens.packs.PackSelectionScreen(mc.getResourcePackRepository(),repo->{mc.options.updateResourcePacks(repo);mc.setScreen(s);},mc.getResourcePackDirectory(),net.minecraft.network.chat.Component.translatable("resourcePack.title")));}
}
