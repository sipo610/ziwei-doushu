import type { ZiweiChart } from '../../types';
import { spatialRelation, type DynamicFrame } from '../dynamic';
import type { TransformPath } from '../engine';

export function transformationId(path:TransformPath) {
  return `hua:${path.sourceStem}:${path.type}:${path.star}:${path.targetBranch ?? 'unknown'}`;
}

export function relationshipGraph(chart:ZiweiChart,frame:DynamicFrame) {
  const palaces=frame.placements.map(p=>{
    const natal=chart.palaces.find(palace=>palace.branch===p.branch)!;
    return {...p,actual:natal.stars,flanks:[(p.branch+11)%12,(p.branch+1)%12],
      moving:frame.starTracks.filter(star=>star.branch===p.branch)};
  });
  return {palaces,roots:frame.roots,layers:{
    natal:frame.layers.natal,decade:frame.layers.decade,annual:frame.layers.annual,
    smallLimit:{status:'UNIMPLEMENTED',reason:'尚未为所选流派独立核对小限起宫、顺逆及边界'},
    monthly:frame.monthly,
    palaceStemFlying:{status:'UNIMPLEMENTED',reason:'本配置采用生年、限干、岁干四化；宫干飞化和自化需另选流派'},
  },
  transformations:frame.paths.map(path=>({...path,evidenceId:transformationId(path),
    targetLabels:path.targetBranch===null?null:
      frame.placements.find(p=>p.branch===path.targetBranch)??null,
    rootRelations:Object.fromEntries(Object.entries(frame.roots).map(([layer,root])=>[layer,
      root===null||path.targetBranch===null?null:spatialRelation(root,path.targetBranch)]))})),
  transformationRelations:frame.relations};
}

export type RelationshipGraph=ReturnType<typeof relationshipGraph>;
