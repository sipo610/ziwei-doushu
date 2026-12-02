import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { scoreFrozen, type BlindCase, type BlindProtocol, type Observation } from '../../lib/ziwei/interpretation/v3/blind';

const [frozenPath, expectedHash, observationsPath]=process.argv.slice(2);
if(!frozenPath||!/^[0-9a-f]{64}$/.test(expectedHash??'')||!observationsPath) {
  throw new Error('usage: score-v3-blind.ts LOCKED_PREDICTIONS.json INDEPENDENTLY_RECORDED_SHA256 OBSERVATIONS.json');
}
const frozenBytes=readFileSync(frozenPath);
if(createHash('sha256').update(frozenBytes).digest('hex')!==expectedHash) throw new Error('frozen prediction hash mismatch');
const frozen:{protocol:BlindProtocol;cases:BlindCase[]}=JSON.parse(frozenBytes.toString('utf8'));
const data:{revealedAt:string;custodian:string;observations:Observation[]}=JSON.parse(readFileSync(observationsPath,'utf8'));
if(!data.custodian?.trim()) throw new Error('record independent observation custodian');
console.log(JSON.stringify(scoreFrozen(frozen.protocol,frozen.cases,data.observations,data.revealedAt),null,2));
