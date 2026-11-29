const encoder = new TextEncoder();
const cookieName = '__Host-hey-takanosan-session';
const visitorId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export async function browserIdentity(request,env,mayCreate=false,now=Date.now()) {
  const secret=env.HEY_TAKANOSAN_CALLBACK_SECRET;
  if(env.HEY_TAKANOSAN_STAGING_AUTH!=='public'||new URL(request.url).protocol!=='https:')throw Error('invalid_session');
  const token=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if(token){const [id,time,signature,...extra]=token.split('.');const expires=Number(time);
    if(!extra.length&&visitorId.test(id)&&/^\d{13}$/.test(time)&&expires>now&&expires<=now+14400000&&/^[a-f0-9]{64}$/.test(signature||'')){
      const valid=await crypto.subtle.verify('HMAC',await key(secret),Uint8Array.from(signature.match(/../g),x=>parseInt(x,16)),encoder.encode(`visitor:${env.HEY_TAKANOSAN_PUBLIC_ORIGIN}:${id}:${time}`));
      if(valid)return {owner:id};
    }
  }
  if(!mayCreate)throw Error('invalid_session');
  const id=crypto.randomUUID(),time=String(now+14400000);
  const signature=hex(await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(`visitor:${env.HEY_TAKANOSAN_PUBLIC_ORIGIN}:${id}:${time}`)));
  return {owner:id,cookie:`${cookieName}=${id}.${time}.${signature}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=14400`};
}
export async function ownerIdentity(request,env){return (await browserIdentity(request,env)).owner;}
async function key(secret) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('signing_key');
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name:'HMAC', hash:'SHA-256' }, false, ['sign','verify']);
}
const hex = value => [...new Uint8Array(value)].map(b => b.toString(16).padStart(2,'0')).join('');
export async function callbackToken(secret, id, expires) {
  return `${expires}.${hex(await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(`audio:${id}:${expires}`)))}`;
}
export async function callbackSessionToken(secret,id){
 return `session.${hex(await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(`audio-session:${id}`)))}`;
}
export async function validCallback(secret, id, token, now = Date.now()) {
  if(typeof token==='string'&&/^session\.[a-f0-9]{64}$/.test(token)){
    const signature=token.slice(8);
    return crypto.subtle.verify('HMAC',await key(secret),Uint8Array.from(signature.match(/../g),x=>parseInt(x,16)),encoder.encode(`audio-session:${id}`));
  }
  if (typeof token !== 'string' || !/^\d{13}\.[a-f0-9]{64}$/.test(token)) return false;
  const [time, signature] = token.split('.'), expires = Number(time);
  if (expires < now || expires > now + 150000) return false;
  return crypto.subtle.verify('HMAC', await key(secret), Uint8Array.from(signature.match(/../g), x => parseInt(x,16)), encoder.encode(`audio:${id}:${expires}`));
}
export function liveReady(env) {
  if (env.HEY_TAKANOSAN_LIVE_ENABLED !== 'true') return false;
  try {
    const origin = new URL(env.HEY_TAKANOSAN_PUBLIC_ORIGIN);
    return origin.protocol === 'https:' && !['localhost','127.0.0.1','[::1]'].includes(origin.hostname) && origin.origin === env.HEY_TAKANOSAN_PUBLIC_ORIGIN &&
      !!env.HEY_TAKANOSAN_SFU_APP_ID && !!env.HEY_TAKANOSAN_SFU_APP_SECRET && !!env.AI &&
      env.HEY_TAKANOSAN_CALLBACK_SECRET?.length >= 32 && env.HEY_TAKANOSAN_STAGING_AUTH === 'public';
  } catch { return false; }
}
