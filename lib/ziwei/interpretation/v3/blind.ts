export type Assertion='PRESENT'|'ABSENT'|'ABSTAIN';
export type ObservationState='PRESENT'|'ABSENT'|'UNKNOWN';
export interface Window {event:string; start:string; endExclusive:string; permutationBlock:string}
export interface ObservableSpec {id:string;definition:string;maximumDays:number}
export interface BlindProtocol {
  mode:'PROSPECTIVE_BLIND'|'RETROSPECTIVE';
  frozenAt:string; observationCutoff:string; specs:ObservableSpec[]; windows:Window[];
  exposeOutcomesToModelDuringDevelopment:false;
  permutations:number; randomSeed:number;
}
export interface BlindCase {id:string; assertions:{window:number;state:Assertion; evidenceIds:string[]}[]}
export interface Observation {window:number;state:ObservationState}
const msPerDay=86400000;
const day=(date:string)=>{
  const value=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(value)||new Date(value).toISOString().slice(0,10)!==date) throw new Error('invalid civil date '+date);
  return value;
};
function measures(observations:ObservationState[],claims:Assertion[]) {
  const counts={hit:0,miss:0,falsePositive:0,correctNegative:0,abstain:0,unknownObserved:0,missedOnAbstention:0};
  observations.forEach((observed,i)=>{
    const assertion=claims[i];
    if(observed==='UNKNOWN') counts.unknownObserved++;
    else if(assertion==='ABSTAIN') {
      counts.abstain++;
      if(observed==='PRESENT') counts.missedOnAbstention++;
    } else if(assertion==='PRESENT') {
      if(observed==='PRESENT') counts.hit++;else counts.falsePositive++;
    } else if(observed==='PRESENT') counts.miss++;else counts.correctNegative++;
  });
  return counts;
}
const similarity=(m:ReturnType<typeof measures>)=>{
  const denominator=m.hit+m.miss+m.missedOnAbstention+m.falsePositive;
  return denominator?m.hit/denominator:null;
};

export function scoreFrozen(protocol:BlindProtocol,cases:BlindCase[],observations:Observation[],revealedAt:string) {
  const frozen=Date.parse(protocol.frozenAt),revealed=Date.parse(revealedAt);
  if(!Number.isFinite(frozen)||!Number.isFinite(revealed)||revealed<frozen) throw new Error('reveal predates freeze');
  if(!['PROSPECTIVE_BLIND','RETROSPECTIVE'].includes(protocol.mode)||protocol.exposeOutcomesToModelDuringDevelopment!==false) {
    throw new Error('invalid or contaminated protocol');
  }
  if(!Number.isInteger(protocol.permutations)||protocol.permutations<0||protocol.permutations>10000
    ||!Number.isInteger(protocol.randomSeed)||protocol.randomSeed<0||protocol.randomSeed>0xffffffff) throw new Error('invalid permutation profile');
  const specs=new Map(protocol.specs.map(s=>[s.id,s]));
  if(specs.size!==protocol.specs.length||protocol.specs.some(s=>!s.id||!s.definition.trim()
    ||!Number.isInteger(s.maximumDays)||s.maximumDays<1||s.maximumDays>366)) throw new Error('invalid event definitions');
  const windows=new Set<string>();
  const outsideScope=new Set<number>();
  const cutoff=day(protocol.observationCutoff);
  protocol.windows.forEach((w,i)=>{
    const end=day(w.endExclusive),start=day(w.start);
    const key=JSON.stringify([w.event,w.start,w.endExclusive]);
    if(windows.has(key)||!w.permutationBlock||start>=end||end>cutoff) throw new Error('invalid or duplicate window');
    windows.add(key);
    const spec=specs.get(w.event);
    if(!spec||(end-start)/msPerDay>spec.maximumDays) outsideScope.add(i);
    if(protocol.windows.slice(0,i).some(p=>p.event===w.event&&p.endExclusive>w.start&&p.start<w.endExclusive)) {
      throw new Error('overlapping scopes for same event');
    }
  });
  const states=protocol.windows.map<ObservationState>(()=>'UNKNOWN');
  const seen=new Set<number>();
  for(const o of observations) {
    if(!Object.hasOwn(states,o.window)||seen.has(o.window)||!['PRESENT','ABSENT','UNKNOWN'].includes(o.state)) {
      throw new Error('invalid or duplicate observation');
    }
    states[o.window]=o.state;
    seen.add(o.window);
  }
  if(cases.length!==2||new Set(cases.map(c=>c.id)).size!==2||cases.some(c=>!c.id)) throw new Error('two distinct anonymous candidates required');
  const active=states.flatMap((_,i)=>outsideScope.has(i)?[]:[i]);
  let broadExcluded=0;
  const claims=cases.map(c=>{
    const assertions=new Map<number,Assertion>();
    for(const a of c.assertions) {
      if(!Object.hasOwn(states,a.window)||assertions.has(a.window)||!['PRESENT','ABSENT','ABSTAIN'].includes(a.state)
        ||(a.state!=='ABSTAIN'&&(!Array.isArray(a.evidenceIds)||!a.evidenceIds.some(x=>x.trim())))) throw new Error('invalid or duplicate assertion');
      assertions.set(a.window,a.state);
      if(outsideScope.has(a.window)&&a.state!=='ABSTAIN') broadExcluded++;
    }
    return active.map(i=>assertions.get(i)??'ABSTAIN');
  });
  const truth=active.map(i=>states[i]);
  const scores=claims.map(c=>measures(truth,c));
  const known=truth.filter(t=>t!=='UNKNOWN').length;
  const eventDiscrimination=truth.reduce((n,t,i)=>n+Number(t!=='UNKNOWN'&&claims[0][i]!==claims[1][i]),0);
  if(!known||scores.every(m=>m.abstain===known)) return {
    status:'NO_ELIGIBLE_NON_ABSTAINING_PREDICTIONS',metrics:null,eventDiscrimination,broadExcluded,known,
  };
  const blocks=new Map<string,number[]>();
  active.forEach((i,j)=>{
    if(truth[j]==='UNKNOWN') return;
    const w=protocol.windows[i],key=JSON.stringify([w.event,w.permutationBlock]);
    const block=blocks.get(key)??[];
    block.push(j);
    blocks.set(key,block);
  });
  let randomState=protocol.randomSeed;
  const integer=(n:number)=>{
    randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;
    return Math.floor(randomState*n/4294967296);
  };
  const dataset=[...blocks.values()].some(block=>new Set(block.map(j=>truth[j])).size>1);
  const observed=scores.map(similarity);
  const tails=observed.map(()=>0);
  const repetitions=dataset?protocol.permutations:0;
  for(let k=0;k<repetitions;k++){
    const draw=[...truth];
    for(const block of blocks.values()){
      for(let p=block.length-1;p>=1;p--) {
        const j=block[p],swap=block[integer(p+1)];
        [draw[j],draw[swap]]=[draw[swap],draw[j]];
      }
    }
    const maximum=Math.max(...claims.map(c=>similarity(measures(draw,c))??-1));
    observed.forEach((score,i)=>{if(score!==null&&maximum>=score) tails[i]++;});
  }
  return {status:protocol.mode,known,broadExcluded,eventDiscrimination,
    metrics:scores.map((m,i)=>({...m,caseId:cases[i].id,coverage:(known-m.abstain)/known,
      positiveJaccard:observed[i],familywisePermutationTail:repetitions&&observed[i]!==null?(1+tails[i])/(repetitions+1):null})),
    baseline:{repetitions,method:'shared within-event/time-block shuffle; maximum statistic across both candidate tests'},
    interpretation:'DESCRIPTIVE_ONLY_NO_BIRTH_TIME_PROBABILITIES',
  };
}
