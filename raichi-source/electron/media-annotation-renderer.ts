import {BrowserWindow,nativeImage,type NativeImage} from 'electron';
import {randomUUID} from 'node:crypto';
import type {MediaAnnotation} from '../src/shared/media';
import {paintMediaAnnotations} from '../src/shared/media-annotations';

/** A dedicated sandbox: no preload, Node, network, navigation, file access or renderer-supplied code. */
export class MediaAnnotationRenderer {
  private window?:BrowserWindow;private queue:Promise<unknown>=Promise.resolve();private pending=0;private closed=false;
  flatten(image:NativeImage,items:MediaAnnotation[]):Promise<NativeImage>{
    if(this.closed)return Promise.reject(Error('The image editor is closing.'));
    if(this.pending>=4)return Promise.reject(Error('Another image is rendering. Try again in a moment.'));
    this.pending++;
    const job=this.queue.catch(()=>{}).then(()=>this.render(image,items)).finally(()=>{this.pending--;});this.queue=job;return job;
  }
  private async render(image:NativeImage,items:MediaAnnotation[]){
    if(this.closed)throw Error('The image editor is closing.');
    const win=this.window??=new BrowserWindow({show:false,skipTaskbar:true,width:16,height:16,webPreferences:{partition:`raichi-image-${randomUUID()}`,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,devTools:false,backgroundThrottling:false,offscreen:true}});
    if(win.webContents.getURL()===''){
      win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());
      win.webContents.session.setPermissionRequestHandler((_contents,_permission,reply)=>reply(false));
      win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','file://*/*','ftp://*/*','ws://*/*','wss://*/*']},(_details,reply)=>reply({cancel:true}));
    }
    const {width,height}=image.getSize();let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      const task=(async()=>{
        if(win.webContents.getURL()==='')await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; script-src \'none\'"><canvas></canvas>'));
        const value=await win.webContents.executeJavaScript(`(async()=>{const canvas=document.querySelector('canvas');canvas.width=${width};canvas.height=${height};try{const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image rendering unavailable');const image=new Image();image.src=${JSON.stringify(image.toDataURL())};await image.decode();ctx.drawImage(image,0,0);(${paintMediaAnnotations.toString()})(ctx,${JSON.stringify(items)});return canvas.toDataURL('image/png');}finally{canvas.width=0;canvas.height=0;}})()`);
        if(typeof value!=='string'||!value.startsWith('data:image/png;base64,')||value.length>140_000_000)throw Error('The annotated image could not be rendered.');
        const output=nativeImage.createFromDataURL(value),size=output.getSize();if(output.isEmpty()||size.width!==width||size.height!==height)throw Error('The annotated image could not be rendered.');return output;
      })();
      return await Promise.race([task,new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>{if(!win.isDestroyed())win.destroy();if(this.window===win)this.window=undefined;reject(Error('Image rendering timed out. Try a smaller image.'));},15000);})]);
    }catch(error){if(!win.isDestroyed())win.destroy();if(this.window===win)this.window=undefined;throw error;}finally{if(timer)clearTimeout(timer);}
  }
  close(){this.closed=true;if(this.window&&!this.window.isDestroyed())this.window.destroy();this.window=undefined;}
}
