// 서버가 없으므로 기기마다 서명 키를 만들고, 구독 정보와 함께 코드 하나로 묶어 사용자가 GitHub Secret에 넣는다.
const $ = (id) => document.getElementById(id);
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const KEY = 'push-code';
const say = (t) => { $('pushmsg').textContent = t; };
const show = (code) => { $('code').value = code; $('codebox').hidden = false; $('try').hidden = false; $('on').textContent = '코드 새로 만들기'; };
const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

async function enable() {
  $('on').disabled = true;
  try {
    if ((await Notification.requestPermission()) !== 'granted') return say('알림이 차단되어 있어요. 휴대폰이나 브라우저 설정에서 이 사이트의 알림을 허용해 주세요.');
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = await crypto.subtle.exportKey('raw', pair.publicKey);
    const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(pub) });
    const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const code = b64(new TextEncoder().encode(JSON.stringify({ subscription, publicKey: b64(pub), privateKey: d })));
    localStorage.setItem(KEY, code);
    show(code); say('기기 코드를 만들었어요. 아래 코드를 GitHub에 저장하면 연결이 끝나요.');
  } catch (e) { console.error(e); say('알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.'); }
  finally { $('on').disabled = false; }
}
if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
  $('on').hidden = true;
  say(ios ? 'Safari 공유 버튼 → "홈 화면에 추가"를 한 뒤, 홈 화면의 아이콘으로 열면 알림을 켤 수 있어요.' : '이 브라우저는 푸시 알림을 지원하지 않아요. Chrome으로 열어 주세요.');
} else {
  $('on').onclick = enable;
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); say('복사했어요.'); } catch { $('code').select(); say('코드를 길게 눌러 복사해 주세요.'); } };
  $('try').onclick = async () => (await navigator.serviceWorker.ready).showNotification('인피니트 공연 (예시)', { body: '이런 모양으로 알림이 와요.', icon: 'app-icon-192.png' });
  say('새 공연 소식이 있을 때만 알림을 보내요.');
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    const code = localStorage.getItem(KEY);
    if (code && (await reg.pushManager.getSubscription())) show(code);
  } catch (e) { console.error(e); }
}
