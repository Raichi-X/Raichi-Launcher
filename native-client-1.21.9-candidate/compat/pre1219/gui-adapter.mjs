/** The 1.21.6–8 GUI uses ResourceLocation font IDs and primitive GLFW input. */
import path from 'node:path';
import {promises as fs} from 'node:fs';
import assert from 'node:assert/strict';

// Remove only the constructor wrapper, keeping nested calls and their arguments
// intact. A regex ending at the first ')' would corrupt the font expression.
function unwrapFont(source){
  const pattern=/new (?:net\.minecraft\.network\.chat\.)?FontDescription\.Resource\(/g;
  let match;
  while((match=pattern.exec(source))){
    let depth=1,end=pattern.lastIndex,quote='',escaped=false;
    for(;end<source.length&&depth;end++){
      const char=source[end];
      if(quote){if(escaped)escaped=false;else if(char==='\\')escaped=true;else if(char===quote)quote='';continue;}
      if(char==='"'||char==="'"){quote=char;continue;}
      if(char==='(')depth++;else if(char===')')depth--;
    }
    assert.equal(depth,0,'Unterminated FontDescription wrapper');
    const inner=source.slice(pattern.lastIndex,end-1);
    source=source.slice(0,match.index)+inner+source.slice(end);
    pattern.lastIndex=match.index;
  }
  return source;
}

export function adaptGui(source,name,minecraft){
  let s=unwrapFont(source).replaceAll('FontDescription.DEFAULT','net.minecraft.network.chat.Style.DEFAULT_FONT');
  // Each old Style identifies its font directly, including the Minecraft default.
  s=s.replace(/import net\.minecraft\.network\.chat\.FontDescription;\r?\n/g,'')
    .replace(/\b(?:net\.minecraft\.network\.chat\.)?FontDescription\s+(\w+)/g,'net.minecraft.resources.ResourceLocation $1')
    .replaceAll('.submitOutline(','.renderOutline(').replaceAll('void submitOutline(','void renderOutline(')
    .replaceAll('getWindow().handle()','getWindow().getWindow()')
    .replaceAll('InputConstants.isKeyDown(mc.getWindow(),','InputConstants.isKeyDown(mc.getWindow().getWindow(),')
    .replaceAll('getProfile().id()','getProfile().getId()')
    .replaceAll('mc.debugEntries.isF3Visible()','mc.getDebugOverlay().showDebugScreen()')
    .replaceAll('mc.debugEntries.toggleF3Visible()','mc.getDebugOverlay().toggleOverlay()');
  if(name==='NametagPresentation.java')s=s.replace('text.getStyle().getFont() instanceof FontDescription.Resource font&&font.id().getNamespace().equals("raichi")','text.getStyle().getFont().getNamespace().equals("raichi")');
  if(name==='ProfileSwitchBridge.java')s=s.replace('mc.disconnectFromWorld(Component.literal("Saving before switching launcher profiles"));','mc.disconnectWithSavingScreen();');
  // The existing MenuPointer owns the native GLFW cursor on this release. Do
  // not install a second cursor or reset it on every draw call.
  if(['RaichiButton.java','StudioFeatureCard.java','NativeScrollThemeMixin.java'].includes(name))s=s.replace(/^\s*if\([^\r\n]*\)g\.requestCursor\([^\r\n]*\);\r?\n/gm,'\n');
  if(name==='RaichiButton.java')s=s.replace('onPress(in.raichi.client.compat.input.InputWithModifiers input){pressedAt=System.nanoTime();super.onPress(input);}', 'onPress(){pressedAt=System.nanoTime();super.onPress();}');
  if(name==='StudioGraphics.java')s=s.replace(/^\s*@Override public void requestCursor\([^\r\n]*\r?\n/gm,'\n');
  if(name==='CrosshairRenderer.java'&&minecraft==='1.21.6')s=s.replace('g.fill(net.minecraft.client.renderer.RenderPipelines.GUI_INVERT,x,y,right,bottom,(color&0xFF000000)|0xFFFFFF);','g.blit(net.minecraft.client.renderer.RenderPipelines.CROSSHAIR,net.minecraft.resources.ResourceLocation.withDefaultNamespace("textures/misc/white.png"),x,y,0f,0f,right-x,bottom-y,1,1,1,1,(color&0xFF000000)|0xFFFFFF);');
  if(name==='NativeScrollPointerAccessor.java')s=s.replace('@Invoker("isOverScrollbar") boolean raichi$isOverScrollbar(double x,double y);',`@Invoker("scrollBarX") int raichi$scrollBarX();
    @Invoker("scrollbarVisible") boolean raichi$scrollbarVisible();
    default boolean raichi$isOverScrollbar(double x,double y){var area=(AbstractScrollArea)(Object)this;int left=raichi$scrollBarX();return raichi$scrollbarVisible()&&x>=left&&x<=left+6&&y>=area.getY()&&y<area.getBottom();}`);
  if(name==='NativeScrollThemeMixin.java')s=s.replace(/^\s*@Shadow protected abstract boolean isOverScrollbar\([^\r\n]*\r?\n/gm,'\n')
    .replace('raichi$bar(GuiGraphics g,int mouseX,int mouseY,CallbackInfo ci){','raichi$bar(GuiGraphics g,CallbackInfo ci){')
    .replace('boolean hover=isOverScrollbar(mouseX,mouseY);','var mc=Minecraft.getInstance();boolean hover=((NativeScrollPointerAccessor)(Object)this).raichi$isOverScrollbar(mc.mouseHandler.getScaledXPos(mc.getWindow()),mc.mouseHandler.getScaledYPos(mc.getWindow()));');
  if(name==='NativeListThemeMixin.java')s=s.replace('raichi$row(GuiGraphics g,int mouseX,int mouseY,float delta,@Coerce Object entry,CallbackInfo ci){','raichi$row(GuiGraphics g,int mouseX,int mouseY,float delta,int index,int left,int top,int width,int height,CallbackInfo ci){\n        var nativeList=(AbstractSelectionList<?>)(Object)this;if(index<0||index>=nativeList.children().size())return;Object entry=nativeList.children().get(index);')
    .replace('((net.minecraft.client.gui.components.events.GuiEventListener)entry).isMouseOver(mouseX,mouseY)','mouseX>=left&&mouseX<left+width&&mouseY>=top&&mouseY<top+height')
    .replace('var bounds=(net.minecraft.client.gui.layouts.LayoutElement)entry;','')
    .replace('int x=bounds.getX(),y=bounds.getY()+1,w=bounds.getWidth(),h=Math.max(1,bounds.getHeight()-2);','int x=left,y=top+1,w=width,h=Math.max(1,height-2);')
    .replace('raichi$selection(GuiGraphics g,@Coerce Object entry,int color,CallbackInfo ci){','raichi$selection(GuiGraphics g,int top,int width,int height,int color,int background,CallbackInfo ci){\n        Object entry=((AbstractSelectionList<?>)(Object)this).getSelected();if(entry==null)return;');
  if(name==='MinecraftInterfaceOwnership.java')s=s.replace('ManageServerScreen.class','EditServerScreen.class');
  if(name==='RaichiClient.java')s=s.replace('new net.minecraft.client.gui.screens.ChatScreen(text,false)','new net.minecraft.client.gui.screens.ChatScreen(text)');
  if(name==='NativeMusic.java')s=s.replace('new net.minecraft.util.InclusiveRange<>(version));','version,java.util.Optional.empty());').replace('PackMetadataSection.CLIENT_TYPE.codec()','PackMetadataSection.CODEC');
  if(name==='CreatorPages.java'||name==='LocalFeaturePreview.java')s=s.replace('mc.getEntityRenderDispatcher().getPlayerRenderer(mc.player)','(net.minecraft.client.renderer.entity.player.PlayerRenderer)mc.getEntityRenderDispatcher().getRenderer(mc.player)');
  if(name==='NativeServerTextMixin.java'){
    // The old native entry passes the row width to render rather than exposing
    // a separate content-width getter. Use that exact width for MOTD layout.
    s=s.replace('method="renderContent"','method="render"').replaceAll('method="renderContent"','method="render"')
      .replace('var entry=(ServerSelectionList.OnlineServerEntry)(Object)this;','')
      .replace('entry.getContentWidth()-35','raichi$rowWidth-35');
    s=s.replace('public abstract class NativeServerTextMixin {','public abstract class NativeServerTextMixin {\n    @org.spongepowered.asm.mixin.Unique private int raichi$rowWidth;\n    @org.spongepowered.asm.mixin.injection.Inject(method="render",at=@At("HEAD")) private void raichi$size(GuiGraphics g,int index,int top,int left,int width,int height,int mouseX,int mouseY,boolean hover,float delta,org.spongepowered.asm.mixin.injection.callback.CallbackInfo ci){raichi$rowWidth=width;}');
  }
  if(name==='DebugPages.java')s=s.replace('y=screen.button(()->"Original debug options",()->mc.setScreen(new net.minecraft.client.gui.screens.debug.DebugOptionsScreen()),y);','y=screen.button(()->"Original profiler chart",()->mc.getDebugOverlay().toggleProfilerChart(),y);\n            y=screen.button(()->"Original FPS and tick charts",()->mc.getDebugOverlay().toggleFpsCharts(),y);')
    .replace('mc.debugEntries.setF3Visible(true);','if(!mc.getDebugOverlay().showDebugScreen())mc.getDebugOverlay().toggleOverlay();');
  if(name==='StudioFontPipeline.java')s=s.replace('net.minecraft.client.gui.font.TextRenderable value','net.minecraft.client.gui.font.glyphs.BakedGlyph.GlyphInstance value')
    .replace('value instanceof in.raichi.client.mixin.LegacyGlyphStyleAccess styled?styled.raichi$glyphStyle().getFont().toString():value.getClass().getName()','value.style().getFont().toString()')
    .replace('value.textureView()','value.glyph().textureView()').replaceAll('RenderPipelines.GUI_TEXT_INTENSITY','RenderPipelines.TEXT_INTENSITY');
  if(name==='LegacyGlyphStyleAccess.java')s=s.replace('BakedSheetGlyph$GlyphInstance','BakedGlyph$GlyphInstance');
  if(name==='SmoothFontMixin.java')s=s.replace('import net.minecraft.client.gui.font.TextRenderable;','import net.minecraft.client.gui.font.glyphs.BakedGlyph;')
    .replace('TextRenderable renderable();','BakedGlyph.GlyphInstance instance();').replaceAll('renderable().textureView()','instance().glyph().textureView()').replace('observe(renderable())','observe(instance())')
    .replace('if(!(renderable() instanceof in.raichi.client.mixin.LegacyGlyphStyleAccess styled))return false;','')
    .replace(/&&styled\.raichi\$glyphStyle\(\)\.getFont\(\) instanceof net\.minecraft\.network\.chat\.FontDescription\.Resource font\s+&&font\.id\(\)\.getNamespace\(\)\.equals\("raichi"\)/,'&&instance().style().getFont().getNamespace().equals("raichi")');
  return s;
}

export async function adaptPremiumGuiTree(project,minecraft){
  const root=path.join(project,'src/client/java/in/raichi/client'),changed=[];
  async function visit(folder){for(const row of await fs.readdir(folder,{withFileTypes:true})){
    const file=path.join(folder,row.name);if(row.isDirectory())await visit(file);
    else if(row.isFile()&&row.name.endsWith('.java')){
      const original=await fs.readFile(file,'utf8'),next=adaptGui(original,row.name,minecraft);
      if(next!==original){await fs.writeFile(file,next);changed.push(path.relative(root,file));}
    }
  }}
  await visit(root);assert.ok(changed.length>=12,'Expected the GUI adaptation across the premium client.');return changed;
}
