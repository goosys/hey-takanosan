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
