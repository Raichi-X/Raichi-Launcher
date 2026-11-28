/** A verified replacement is opt-in; never overwrite an existing artifact path. */
export function clientArtifactIdentity(item,previous,allowReplacement=false){
  if(typeof item?.minecraft!=='string'||!/^[\w.+-]{1,80}$/.test(item.minecraft)||!(/^[a-f0-9]{64}$/.test(item.sha256)))throw Error('Invalid exact candidate identity.');
  if(previous?.sha256===item.sha256)return {file:previous.file,filename:previous.filename,unchanged:true};
  if(previous&&!allowReplacement)throw Error(`The release already includes a different verified build for ${item.minecraft}. Review that replacement separately.`);
  const filename=previous?`raichi-client-${item.minecraft}-${item.sha256.slice(0,16)}.jar`:`raichi-client-${item.minecraft}.jar`;
  return {file:`fabric/${item.minecraft}/${filename}`,filename,unchanged:false};
}
