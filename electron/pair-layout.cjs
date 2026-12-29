const {validPortion,trioKey}=require('../src/appPairs.mjs');
const isSide=side=>['left','right','top','bottom'].includes(side);
// Geometry may reverse the handles, but never changes focus or the launched app's identity.
function pairLayout(first,second,meta){
  if(first===second||![first,second].every(id=>typeof id==='string'&&/^\d+-\d+$/.test(id)))return null;
  // A source identity may be bound without requesting a specific side.
  if(!meta||meta.originInstance!=null&&meta.side==null&&meta.axis==null&&meta.portion==null)return 'layout:split:'+first+':'+second;
  let {side,axis,portion}=meta;
  if(side!=null){
    if(!isSide(side))return null;
    if(side==='right'||side==='bottom')[first,second]=[second,first];
    axis=side==='left'||side==='right'?'x':'y';portion=500;
  }
  if(!['x','y'].includes(axis)||!validPortion(portion))return null;
  return ['layout','split',first,second,axis,portion].join(':');
}
function trioLayout(ids,meta){
  if(!Array.isArray(ids)||ids.length!==3||new Set(ids).size!==3||
     !ids.every(id=>typeof id==='string'&&/^\d+-\d+$/.test(id))||
     !meta||!trioKey(meta.keys,meta.axis,meta.shape,meta.cuts))return null;
  return ['layout','trio',...ids,meta.axis,meta.shape,...meta.cuts].join(':');
}
module.exports={pairLayout,trioLayout,isSide};
