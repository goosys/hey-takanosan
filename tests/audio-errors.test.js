import {test} from 'node:test';import assert from 'node:assert/strict';
import {audioFailureMessage} from '../public/audio-errors.js';
test('microphone, quota and upstream failures have distinct safe messages',()=>{
 assert.match(audioFailureMessage({name:'NotAllowedError'},'microphone'),/許可/);
 assert.match(audioFailureMessage({status:429}),/混み合/ );
 assert.match(audioFailureMessage({status:401}),/認証/);
 assert.match(audioFailureMessage({code:'sfu_publish_failed'}),/サーバー/);
 assert.match(audioFailureMessage({code:'sfu_adapter_failed'}),/転送/);
 assert.doesNotMatch(audioFailureMessage({message:'secret-sdp-token'}),/secret-sdp-token|マイクを使えません/);
});

test('WebRTC failures expose only fixed diagnostic codes, never raw browser errors',()=>{
 for(const [message,code] of [['ice_gathering_timeout','ICE_TIMEOUT'],['peer_timeout','RTC_TIMEOUT'],['peer_failed','RTC_FAILED'],['secret-sdp-token','RTC_SETUP'],['toString','RTC_SETUP']]){
  const text=audioFailureMessage({stage:'peer',message});
  assert.ok(text.includes(`［${code}］`));assert.ok(!text.includes(message));
 }
 assert.match(audioFailureMessage({stage:'peer',name:'NotSupportedError'}),/RTC_SETUP/);
});
