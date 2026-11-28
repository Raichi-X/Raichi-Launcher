/** The selected list is displayed highest priority first, matching Minecraft's pack screen. */
export interface ResourcePackOrderItem {
  id:string;
  name:string;
  reference:string;
  kind:'installed'|'builtin'|'missing';
  editable:boolean;
  selected:boolean;
  issue?:string;
  preview?:string;
}
export interface ResourcePackOrderList {
  revision:string;
  packs:ResourcePackOrderItem[];
  selectedIds:string[];
  warnings:string[];
  writable:boolean;
  blockedReason?:string;
}
