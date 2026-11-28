import type {Skin} from './contracts';

/** The unlinked launcher preview is an original neutral placeholder, not an account skin. */
export const defaultPlayer:Readonly<Skin>=Object.freeze({
  id:'raichi-neutral-preview',name:'Raichi preview',model:'classic',favorite:false,
  source:'Raichi original placeholder',preview:'./skinviewer/default-skin.png',
});
