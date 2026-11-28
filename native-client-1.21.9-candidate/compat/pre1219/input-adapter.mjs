import assert from 'node:assert/strict';
import path from 'node:path';
import {promises as fs} from 'node:fs';

const events='in.raichi.client.compat.input';
/** Adapt only the known API signatures, not feature logic or module entries. */
export function adaptInputs(source, name){
  let s=source.replaceAll('net.minecraft.client.input.',events+'.');
  s=s.replace(/KeyMapping\.Category\.register\(ResourceLocation\.fromNamespaceAndPath\("raichi-client", "main"\)\)/g,'"key.categories.raichi-client.main"')
    .replace(/KeyMapping\.Category\s+category/g,'String category');
  const eventType=name=>'(?:(?:'+events.replaceAll('.','\\.')+'\\.)?'+name+')';
  const key=eventType('KeyEvent'),mouse=eventType('MouseButtonEvent'),character=eventType('CharacterEvent');
  // Legacy game inputs carry primitive arguments. Preserve the original event
  // variable as a value object so settings, editor gestures, and shortcuts keep
  // exactly the same higher-level logic.
  const signatures=[
    [new RegExp(`(\\bboolean\\s+keyPressed)\\(\\s*(${key})\\s+(\\w+)\\s*\\)\\s*\\{`,'g'),(_,decl,type,event)=>`${decl}(int raichiKey,int raichiScan,int raichiModifiers){${type} ${event}=new ${type}(raichiKey,raichiScan,raichiModifiers);`],
    [new RegExp(`(\\bboolean\\s+charTyped)\\(\\s*(${character})\\s+(\\w+)\\s*\\)\\s*\\{`,'g'),(_,decl,type,event)=>`${decl}(char raichiChar,int raichiModifiers){${type} ${event}=new ${type}(raichiChar,raichiModifiers);`],
    [new RegExp(`(\\bboolean\\s+mouseClicked)\\(\\s*(${mouse})\\s+(\\w+)\\s*,\\s*boolean\\s+(\\w+)\\s*\\)\\s*\\{`,'g'),(_,decl,type,event,twice)=>`${decl}(double raichiX,double raichiY,int raichiButton){${type} ${event}=${type}.from(raichiX,raichiY,raichiButton);boolean ${twice}=false;`],
    [new RegExp(`(\\bboolean\\s+mouseReleased)\\(\\s*(${mouse})\\s+(\\w+)\\s*\\)\\s*\\{`,'g'),(_,decl,type,event)=>`${decl}(double raichiX,double raichiY,int raichiButton){${type} ${event}=${type}.from(raichiX,raichiY,raichiButton);`],
    [new RegExp(`(\\bboolean\\s+mouseDragged)\\(\\s*(${mouse})\\s+(\\w+)\\s*,\\s*double\\s+(\\w+)\\s*,\\s*double\\s+(\\w+)\\s*\\)\\s*\\{`,'g'),(_,decl,type,event,dx,dy)=>`${decl}(double raichiX,double raichiY,int raichiButton,double ${dx},double ${dy}){${type} ${event}=${type}.from(raichiX,raichiY,raichiButton);`],
    [new RegExp(`(\\bvoid\\s+onRelease)\\(\\s*(${mouse})\\s+(\\w+)\\s*\\)\\s*\\{`,'g'),(_,decl,type,event)=>`${decl}(double raichiX,double raichiY){${type} ${event}=${type}.from(raichiX,raichiY,0);`],
  ];
  for(const [pattern,replacement] of signatures)s=s.replace(pattern,replacement);
  const call='(event|e)',mods=event=>`${event}.key(),${event}.scancode(),${event}.modifiers()`,pos=event=>`${event}.x(),${event}.y(),${event}.button()`;
  s=s.replace(new RegExp(`\\.keyPressed\\(${call}\\)`,'g'),(_,e)=>`.keyPressed(${mods(e)})`)
    .replace(new RegExp(`\\.charTyped\\(${call}\\)`,'g'),(_,e)=>`.charTyped((char)${e}.codepoint(),${e}.modifiers())`)
    .replace(new RegExp(`\\.mouseClicked\\(${call},\\s*(?:twice|doubleClick)\\)`,'g'),(_,e)=>`.mouseClicked(${pos(e)})`)
    .replace(new RegExp(`\\.mouseReleased\\(${call}\\)`,'g'),(_,e)=>`.mouseReleased(${pos(e)})`)
    .replace(new RegExp(`\\.mouseDragged\\(${call},\\s*dx,\\s*dy\\)`,'g'),(_,e)=>`.mouseDragged(${pos(e)},dx,dy)`)
    .replace(new RegExp(`\\.onRelease\\(${call}\\)`,'g'),(_,e)=>`.onRelease(${e}.x(),${e}.y())`)
    .replace(new RegExp(`\\.matches\\(${call}\\)`,'g'),(_,e)=>`.matches(${e}.key(),${e}.scancode())`)
    .replace(new RegExp(`InputConstants\\.getKey\\(${call}\\)`,'g'),(_,e)=>`InputConstants.getKey(${e}.key(),${e}.scancode())`);
  if(name==='KeyboardHandlerMixin.java'){
    s=s.replace('long window, int action, KeyEvent event, CallbackInfo callback) {','long window, int key, int scancode, int action, int modifiers, CallbackInfo callback) {\n        KeyEvent event=new KeyEvent(key,scancode,modifiers);');
  }else if(name==='MouseHandlerMixin.java'){
    s=s.replace('method = "onButton"','method = "onPress"').replace('long window, MouseButtonInfo button, int action, CallbackInfo callback)', 'long window, int button, int action, int modifiers, CallbackInfo callback)').replace('recordMouseClick(button.button())','recordMouseClick(button)');
  }else if(name==='InventoryToolsMixin.java'){
    s=s.replace('raichi$lock(KeyEvent event,CallbackInfoReturnable<Boolean> cir){','raichi$lock(int key,int scancode,int modifiers,CallbackInfoReturnable<Boolean> cir){\n        KeyEvent event=new KeyEvent(key,scancode,modifiers);');
  }else if(name==='StudioEditBox.java'){
    s=s.replace('addFormatter((text,start)->','setFormatter((text,start)->');
  }else if(name==='StudioEditBoxPointerMixin.java'){
    s=s.replace('import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;','import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;')
      .replace('method="findClickedPositionInText"','method="onClick"')
      .replace('raichi$studioPointer(MouseButtonEvent event,CallbackInfoReturnable<Integer> result){','raichi$studioPointer(double mouseX,double mouseY,CallbackInfo result){')
      .replace('if((Object)this instanceof StudioEditBox box)result.setReturnValue(box.studioClickedPosition(event.x()));','if((Object)this instanceof StudioEditBox box){box.moveCursorTo(box.studioClickedPosition(mouseX),net.minecraft.client.gui.screens.Screen.hasShiftDown());result.cancel();}');
  }else if(name==='NativeFieldThemeMixin.java'){
    s=s.replace('@Shadow @Final private java.util.List<EditBox.TextFormatter> formatters;','@Unique private boolean raichi$customFormatter;\n    @Inject(method="setFormatter",at=@At("HEAD")) private void raichi$format(java.util.function.BiFunction<String,Integer,net.minecraft.util.FormattedCharSequence> value,CallbackInfo ci){raichi$customFormatter=true;}')
      .replace('formatters.isEmpty()','!raichi$customFormatter').replace('method="findClickedPositionInText"','method="onClick"')
      .replace('raichi$clicked(MouseButtonEvent event,CallbackInfoReturnable<Integer> result){','raichi$clicked(double mouseX,double mouseY,CallbackInfo result){')
      .replace('result.setReturnValue(StudioFieldLayout.clicked(box.getValue(),view,event.x()-raichi$textLeft(box,view),s->font.width(NativeMenuText.component(s,false))));','box.moveCursorTo(StudioFieldLayout.clicked(box.getValue(),view,mouseX-raichi$textLeft(box,view),s->font.width(NativeMenuText.component(s,false))),net.minecraft.client.gui.screens.Screen.hasShiftDown());result.cancel();');
  }
  return s;
}

export async function adaptPremiumInputTree(project){
  const root=path.join(project,'src/client/java/in/raichi/client');
  const files=[];
  async function visit(folder){for(const row of await fs.readdir(folder,{withFileTypes:true})){
    const file=path.join(folder,row.name);
    if(row.isDirectory())await visit(file);else if(row.isFile()&&row.name.endsWith('.java'))files.push(file);
  }}
  await visit(root);
  const changed=[];
  for(const file of files){
    const original=await fs.readFile(file,'utf8'),next=adaptInputs(original,path.basename(file));
    if(next!==original){await fs.writeFile(file,next);changed.push(path.relative(root,file));}
  }
  assert.ok(changed.length>=20,'Expected input compatibility edits across the complete client.');
  const dest=path.join(root,'compat/input');await fs.mkdir(dest,{recursive:true});
  for(const file of ['KeyEvent.java','CharacterEvent.java','MouseButtonEvent.java','MouseButtonInfo.java'])await fs.copyFile(path.join(import.meta.dirname,file),path.join(dest,file));
  return changed;
}
