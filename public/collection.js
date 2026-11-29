import {sanitizeCollection,expressions,initialMood} from './mood.js';
export function receiveMoodState(state,data,active) {
 if(!active||!expressions.some(([id])=>id===data.expression)||!Number.isFinite(data.lastInputAt)||!Number.isFinite(data.at)||!Number.isFinite(data.revision))return state;
 const assessment=data.assessment===null?undefined:criteriaValues(data.assessment)?data.assessment:state.assessment;
 const expression=displayedExpression(assessment,data.hasInput===true?data.expression:state.expression);
 const fresh=criteriaValues(data.assessment)&&data.assessment.at>(state.collectionAssessedAt??-Infinity);
 return {...state,previewing:false,expression,lastInputAt:data.lastInputAt,updatedAt:data.at,assessment,
  collectionAssessedAt:fresh?data.assessment.at:state.collectionAssessedAt,
  unlocked:fresh?sanitizeCollection([...state.unlocked,...expressions.filter(([id])=>data.assessment.probabilities[id]>=.6).map(([id])=>id)]):state.unlocked};
}
// Earlier clients could unlock these three from idle timers, so their old provenance is unknown.
// The old localStorage entry is retained for recovery; other collected expressions carry forward.
export function migrateLegacyCollection(value){return sanitizeCollection(value).filter(id=>!['sad','teary','crying'].includes(id));}

export function criteriaValues(assessment){
 const p=assessment?.probabilities,keys=[...expressions.map(([id])=>id),'none'];
 if(!Number.isFinite(assessment?.at)||!p||Object.keys(p).length!==keys.length||!keys.every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1)||(assessment.mode!=='independent-noul'&&Math.abs(keys.reduce((n,k)=>n+p[k],0)-1)>.01))return null;
 const decay=Number.isFinite(assessment.decayPoints)?Math.max(0,assessment.decayPoints)/100:0;
 return Object.fromEntries(expressions.map(([id])=>[id,Math.max(0,p[id]-decay)]));
}

export function criteriaDisplayPercent(value){
 return Number.isFinite(value)&&value>=0&&value<=1?Math.round(value*20)*5:null;
}

export function selectCollectedExpression(state,id,{listening=false,preparing=false,demo=false}={}){
 if(listening||preparing||demo||!state.unlocked.includes(id)||!expressions.some(([key])=>key===id))return state;
 return {...state,expression:id,assessment:undefined,previewing:true};
}

export function displayedExpression(assessment,fallback='neutral'){
 const probabilities=criteriaValues(assessment);if(!probabilities)return fallback;
 const maximum=Math.max(...Object.values(probabilities));
 if(maximum===0)return 'neutral';
 if(probabilities[fallback]===maximum)return fallback;
 return expressions.find(([id])=>probabilities[id]===maximum)?.[0]??fallback;
}

export function resetCollection(storage,key){
 const state=initialMood(0);storage.setItem(key,JSON.stringify(state.unlocked));storage.removeItem('hey-takanosan-collection');storage.removeItem('hey-takanosan-criteria-peaks');return state;
}

export function sanitizePeaks(value){
 return Object.fromEntries(expressions.map(([id])=>[id,Number.isFinite(value?.[id])&&value[id]>=0&&value[id]<=1?value[id]:0]));
}
export function updatePeaks(peaks,assessment){
 const previous=sanitizePeaks(peaks);if(!criteriaValues(assessment))return previous;
 return Object.fromEntries(expressions.map(([id])=>[id,Math.max(previous[id],assessment.probabilities[id])]));
}
