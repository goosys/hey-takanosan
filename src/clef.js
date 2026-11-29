import {audioBase64} from './transcription.js';
import {applyReactionPrompts,evidenceCriteria} from './reaction-prompts.js';
export const MODEL = '@cf/cloudflare/clef-omni';
export const reactions = evidenceCriteria;
export const encouragementCriteria={
 discouraged:'酷い言葉や追い詰める内容。表情は必ずnoneにする',unchanged:'励ましとしては届かず、気持ちは変わらない',
 slightly_encouraged:'気遣いが伝わり、少しほっとする',encouraged:'支えを感じ、自信を持ち直す',deeply_encouraged:'深く受け止めてもらえたと感じ、再び踏み出せる'
};
export const semanticQuestions={
 tear_readiness:{type:'noul',instructions:'直近messageで、Takanoさん本人への明確な励まし・具体的な労い・共感・存在や努力の肯定が、異なる言葉で複数回届いているか。涙の準備条件であり、単に優しい声だけではNo。「元気ですか」「こんにちは」「大丈夫？」等の挨拶・体調確認・質問はNo。軽い気遣いや一度だけの励ましもNo。同じ一文の認識重複を複数回と数えない。根拠が足りない場合はNo。'},
 human_voice:{type:'noul',instructions:'添付音声に、人の話し声・笑い声・ため息などの発声が実際に含まれるか。環境音、機械音、風音、音楽だけならNo。messageに文章があっても添付音声が無言ならNo。音声が添付されていなければNo。'},
 positive:{type:'noul',instructions:'発話の一般的な肯定性を評価する。感謝・好意・希望・受容があるか。否定構文や皮肉は文脈を読んで判断する。Takanoさんが励まされるかとは別の評価。'},
 negative:{type:'noul',instructions:'発話に拒絶・非難・悲観・侮辱などの否定的な意味があるか。単語だけで決めず文全体、否定構文、皮肉を読む。'},
 abusive:{type:'noul',instructions:'発話に酷い言葉、罵倒、人格否定、侮辱、脅迫、嘲笑、傷つける皮肉、相手を追い詰める攻撃があるか。誰宛てでも酷い言葉はYes。励ましに悪口を混ぜてもYes。苦しみの相談、暴言を否定する引用、礼儀ある助言は文脈を読み、攻撃と混同しない。'},
 encouragement:{type:'choice',instructions:'少し落ち込んで自信が揺らいでいるTakanoさんが、この発話を受けてどの程度持ち直すか。明るい語の多さではなく、共感・安心・自信への実際の影響を見る。宛先が別人と明らかならunchanged。',criteria:encouragementCriteria},
 supportiveness:{type:'score',instructions:'Takanoさんを支える働きを、順序づけた基準で評価する。優しい共感、努力を認める言葉、無理を求めない気遣いを重視。責任を押し付けたり追い込む言い方や、明らかに別人への言葉は低くする。',criteria:['傷つけたり追い詰める','支えにはなっていない','少しの気遣いが伝わる','努力を認めて安心をもたらす','深く寄り添い、無理なく立ち直れる支えになる']}
};
export function clefRequest(wav,context='') {
 if((wav!==null&&(!(wav instanceof Uint8Array)||wav.length<44||wav.length>768044))||(wav===null&&!context))throw new RangeError('Invalid bounded WAV');
 return applyReactionPrompts({model:'clef-omni',state:{message:context.slice(-1200)},...(wav?{audio:[{content_type:'audio/wav',base64:audioBase64(wav)}]}:{}),questions:{...semanticQuestions}});
}
export function readAssessment(result) {
  const a=result?.answers?.reaction, keys=Object.keys(reactions);
  if(keys.some(id=>Object.hasOwn(result?.answers??{},`reaction_${id}`))){
    const probabilities={};
    for(const id of keys){const answer=result.answers[`reaction_${id}`];if(answer?.type!=='noul'||!Number.isFinite(answer.noul)||answer.noul<0||answer.noul>1)return null;probabilities[id]=answer.noul;}
    const choice=keys.reduce((best,id)=>probabilities[id]>probabilities[best]?id:best,'none');
    return {mode:'independent-noul',choice,confidence:probabilities[choice],probabilities};
  }
  // Transition compatibility for previously issued choice responses only.
  if (a?.type!=='choice' || !keys.includes(a.choice) || !Number.isFinite(a.confidence) || a.confidence<0 || a.confidence>1) return null;
  const p=a.probabilities;
  if (!p || Object.keys(p).length!==keys.length || !keys.every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1) || Math.abs(keys.reduce((sum,k)=>sum+p[k],0)-1)>.01) return null;
  if (keys.some(k=>p[k]>p[a.choice])) return null;
  return {choice:a.choice,confidence:a.confidence,probabilities:Object.fromEntries(keys.map(k=>[k,p[k]]))};
}
export function readSemanticAssessment(result){
 const a=result?.answers;if(!a)return null;
 const probabilities={};for(const key of ['positive','negative','abusive']){const v=a[key];if(v?.type!=='noul'||!Number.isFinite(v.noul)||v.noul<0||v.noul>1)return null;probabilities[key]=v.noul;}
 const e=a.encouragement,keys=Object.keys(encouragementCriteria),p=e?.probabilities;
 if(e?.type!=='choice'||!keys.includes(e.choice)||!p||Object.keys(p).length!==keys.length||!keys.every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=1)||Math.abs(keys.reduce((n,k)=>n+p[k],0)-1)>.01)return null;
 const support=a.supportiveness;if(support?.type!=='score'||!Number.isFinite(support.score)||support.score<0||support.score>4)return null;
 return {...probabilities,encouragement:{choice:e.choice,probabilities:Object.fromEntries(keys.map(k=>[k,p[k]]))},supportiveness:support.score};
}
export function readDecision(result){
 const a=readAssessment(result);if(!a||a.choice==='none'||result?.answers?.abusive?.noul>=.5)return null;
 const maximum=a.probabilities[a.choice];
 if(Object.entries(a.probabilities).some(([key,value])=>key!==a.choice&&value===maximum))return null;
 return a.choice;
}
export async function classifyAudio(ai,wav,context='') {
 const result=await ai.run(MODEL,clefRequest(wav,context));const assessment=readAssessment(result);if(!assessment)return null;
 const abuse=result.answers?.abusive;
 // Never send an attack-derived distribution to the cursor, peaks or collection unlock path.
 const excluded=abuse?.type!=='noul'||!Number.isFinite(abuse.noul)||abuse.noul<0||abuse.noul>1||abuse.noul>=.5;
 let reaction=excluded?{mode:assessment.mode,choice:'none',confidence:1,probabilities:Object.fromEntries(Object.keys(reactions).map(key=>[key,key==='none'?1:0]))}:assessment;
 const semantic=readSemanticAssessment(result),readiness=result.answers?.tear_readiness;
 const clearSupport=semantic&&semantic.supportiveness>=3&&(semantic.encouragement.probabilities.encouraged+semantic.encouragement.probabilities.deeply_encouraged)>=.65;
 const tearsAllowed=!excluded&&clearSupport&&readiness?.type==='noul'&&Number.isFinite(readiness.noul)&&readiness.noul>=.8&&readiness.noul<=1;
 if(!excluded&&!tearsAllowed){
  const probabilities={...reaction.probabilities};const tears=probabilities.teary+probabilities.crying;probabilities.teary=0;probabilities.crying=0;
  if(assessment.mode!=='independent-noul')probabilities[clearSupport?'pleased':'neutral']+=tears;
  const choice=Object.keys(reactions).reduce((best,key)=>probabilities[key]>probabilities[best]?key:best,'none');
  reaction={...reaction,choice,probabilities};
 }
 const filteredResult=assessment.mode==='independent-noul'?{answers:{abusive:abuse,...Object.fromEntries(Object.entries(reaction.probabilities).map(([id,noul])=>[`reaction_${id}`,{type:'noul',noul}]))}}:{answers:{...result.answers,reaction:{type:'choice',...reaction}}};
 return {...reaction,humanVoice:result.answers?.human_voice?.type==='noul'&&Number.isFinite(result.answers.human_voice.noul)&&result.answers.human_voice.noul>=0&&result.answers.human_voice.noul<=1?result.answers.human_voice.noul:0,semantic,expression:excluded?null:readDecision(filteredResult)};
}
