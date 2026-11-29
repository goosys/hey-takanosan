import {test} from 'node:test';import assert from 'node:assert/strict';import {stat} from 'node:fs/promises';
import {character} from '../public/character.js';import {expressions} from '../public/mood.js';
test('all expressions have separate compact hero and matching thumbnail assets',async()=>{
 for(const [id] of expressions){
  for(const [hero,budget] of [[true,200000],[false,30000]]){
   const markup=character(id,hero),name=`hey-takanosan-${id}-${hero?'hero':'thumb'}-v2.webp`;
   assert.ok(markup.includes(name));const info=await stat(new URL(`../public/images/${name}`,import.meta.url));assert.ok(info.size<budget);
  }
 }
 assert.ok(character('invalid',true).includes('hey-takanosan-neutral-hero-v2.webp'));
});
