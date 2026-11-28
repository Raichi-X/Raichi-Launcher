/** Calendar-version families are candidates, never a promise of compatibility. */
export const calendarRelease = id => typeof id==='string'&&/^(?:2[6-9]|[3-9][0-9])\.[1-9]\d{0,2}(?:\.\d{1,3})?$/.test(id);
export const legacyRelease = id => typeof id==='string'&&/^1\.16(?:\.[1-5])?$/.test(id);

/** Detect the actual API from the verified Minecraft JAR, not its release number. */
export function guiApiShape({minecraft,gui,classes}){
  const hasClass=name=>classes.has('net/minecraft/client/gui/'+name+'.class');
  const oldScreen=/\bscreen;/.test(minecraft)&&/\bsetScreen\(/.test(minecraft)&&/\bgetOverlay\(/.test(minecraft);
  const splitScreen=/\bscreen\(\)/.test(gui)&&/\boverlay\(\)/.test(gui)&&/\bsetScreen\(/.test(gui)&&hasClass('Hud');
  if(!oldScreen&&!splitScreen)throw Error('Minecraft changed its screen API. A native adapter update is required.');
  const extractor=hasClass('GuiGraphicsExtractor');
  if(!extractor&&!hasClass('GuiGraphics'))throw Error('Minecraft changed its GUI graphics API. A native adapter update is required.');
  return {screen:splitScreen?'split':'legacy',graphics:extractor?'extractor':'direct'};
}
