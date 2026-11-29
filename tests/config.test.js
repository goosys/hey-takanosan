import {test} from 'node:test';
import assert from 'node:assert/strict';
import config from '../cloudflare.config.ts';

test('production and native previews keep one Worker while local capture stays offline',()=>{
 const previous={origin:process.env.PUBLIC_ORIGIN,live:process.env.LIVE_ENABLED,domain:process.env.CUSTOM_DOMAIN};
 try{
  process.env.CUSTOM_DOMAIN='';
  process.env.PUBLIC_ORIGIN='https://hey-takanosan.example';
  process.env.LIVE_ENABLED='true';
  const local=config({mode:'development',isPreview:false}).worker;
  assert.equal(local.env.LIVE_ENABLED.value,'false');assert.equal(local.env.AI,undefined);
  for(const context of [{mode:'production',isPreview:false},{mode:'preview',isPreview:false},{mode:'production',isPreview:true}]){
   const worker=config(context).worker;
   assert.equal(worker.name,'hey-takanosan');assert.equal(worker.env.PUBLIC_ORIGIN.value,'https://hey-takanosan.example');
   assert.equal(worker.env.AUTH_MODE.value,'public');assert.equal(worker.env.CALLBACK_SECRET.type,'secret');
  }
  process.env.CUSTOM_DOMAIN='hey-takanosan.example';
  assert.deepEqual(config({mode:'production',isPreview:false}).worker.domains,[{hostname:'hey-takanosan.example',production:true,previews:false}]);
  assert.deepEqual(config({mode:'production',isPreview:true}).worker.domains,[]);
  process.env.CUSTOM_DOMAIN='other.example';
  assert.throws(()=>config({mode:'production',isPreview:false}),/must match/);
  process.env.CUSTOM_DOMAIN='';
  process.env.LIVE_ENABLED='false';
  assert.equal(config({mode:'preview',isPreview:true}).worker.env.AUTH_MODE.value,'disabled');
  process.env.LIVE_ENABLED='true';
  for(const origin of ['', 'http://hey-takanosan.example','https://hey-takanosan.example/path']){
   process.env.PUBLIC_ORIGIN=origin;
   assert.throws(()=>config({mode:'production',isPreview:false}),/exact HTTPS/);
  }
 }finally{
  for(const [key,value] of [['PUBLIC_ORIGIN',previous.origin],['LIVE_ENABLED',previous.live],['CUSTOM_DOMAIN',previous.domain]]){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
});
