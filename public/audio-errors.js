// Fixed messages only: never render raw upstream responses, SDP or credentials.
export function audioFailureMessage(error,phase='connection') {
  if(phase==='microphone') {
    if(error?.name==='NotAllowedError')return 'マイクが許可されていません。ブラウザの設定をご確認ください。';
    if(error?.name==='NotFoundError')return 'マイクが見つかりません。';
    if(error?.name==='NotReadableError')return 'マイクを取得できません。他のアプリの使用状況をご確認ください。';
    if(error?.message==='unsupported')return 'このブラウザではマイク入力を利用できません。SafariやChromeで開いてください。';
    return 'マイクの取得に失敗しました。';
  }
  if(phase==='capture')return 'マイク音声を読み込めません。別のブラウザでお試しください。';
  if(error?.status===429)return '接続が混み合っています。しばらくしてからお試しください。';
  if(error?.status===401)return '認証の有効期限が切れました。ページを再読み込みしてください。';
  if(error?.status===403)return '音声接続が許可されませんでした。ページを再読み込みしてください。';
  if(error?.code==='sfu_publish_failed')return '音声サーバーへの接続に失敗しました。';
  if(error?.code==='sfu_adapter_failed')return '音声の転送を開始できませんでした。';
  if(error?.stage==='events')return '音声の接続を確立できませんでした。';
  if(error?.stage==='peer') {
    // Fixed connection codes only: never expose browser error text or media data.
    const codes={ice_gathering_timeout:'ICE_TIMEOUT',peer_timeout:'RTC_TIMEOUT',peer_failed:'RTC_FAILED'};
    const code=Object.hasOwn(codes,error?.message)?codes[error.message]:'RTC_SETUP';
    return `音声通信を確立できませんでした［${code}］。ネットワーク接続をご確認ください。`;
  }
  return '音声接続に失敗しました。時間をおいてお試しください。';
}
