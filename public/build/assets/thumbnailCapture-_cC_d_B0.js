var e=e=>new Promise(t=>window.setTimeout(t,e));function t(e){let t=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"><script>(function () {
  function grab() {
    var best = null, area = 0, list = document.getElementsByTagName('canvas');
    for (var i = 0; i < list.length; i++) {
      var a = list[i].width * list[i].height;
      if (a > area) { area = a; best = list[i]; }
    }
    if (!best) { parent.postMessage({ arcadeThumb: 1, error: 'no-canvas' }, '*'); return; }
    try { parent.postMessage({ arcadeThumb: 1, dataUrl: best.toDataURL('image/png') }, '*'); }
    catch (e) { parent.postMessage({ arcadeThumb: 1, error: 'failed' }, '*'); }
  }
  function press(code, key) {
    var o = { code: code, key: key, bubbles: true, cancelable: true };
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', o));
      setTimeout(function () { document.dispatchEvent(new KeyboardEvent('keyup', o)); }, 120);
    } catch (e) {}
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) { return; }
    if (e.data === 'arcade-capture') { grab(); }
    if (e.data === 'arcade-start') { press('Enter', 'Enter'); setTimeout(function () { press('Space', ' '); }, 250); }
  });
})();<\/script>`,n=e.match(/^\s*<!doctype[^>]*>/i);return n?n[0]+t+e.slice(n[0].length):t+e}function n(e,n){return new Promise(r=>{e.onload=()=>r(),e.srcdoc=t(n)})}function r(e){e.contentWindow?.postMessage(`arcade-start`,`*`)}function i(e){let t=document.createElement(`canvas`);t.width=16,t.height=16;let n=t.getContext(`2d`);if(!n)return!1;n.drawImage(e,0,0,16,16);let r=n.getImageData(0,0,16,16).data;for(let e=4;e<r.length;e+=4)if(Math.abs(r[e]-r[0])+Math.abs(r[e+1]-r[1])+Math.abs(r[e+2]-r[2])>24)return!1;return!0}async function a(e){let t=new Image;if(t.src=e,await t.decode(),t.width===0||t.height===0)throw Error(`empty canvas`);if(i(t))return`blank`;let n=document.createElement(`canvas`);n.width=640,n.height=360;let r=n.getContext(`2d`);if(!r)throw Error(`no 2d context`);r.fillStyle=`#000`,r.fillRect(0,0,640,360);let a=Math.min(640/t.width,360/t.height),o=t.width*a,s=t.height*a;r.imageSmoothingEnabled=a<1,r.drawImage(t,(640-o)/2,(360-s)/2,o,s);for(let[e,t]of[[`image/webp`,`webp`],[`image/jpeg`,`jpg`]]){let r=await new Promise(t=>n.toBlob(t,e,.85));if(r&&r.type===e&&r.size<=460800)return new File([r],`auto-thumbnail.${t}`,{type:e})}throw Error(`could not encode`)}function o(e,t=3e3){return new Promise(n=>{let r=e.contentWindow;if(!r){n({error:`failed`});return}let i=e=>{window.clearTimeout(s),window.removeEventListener(`message`,o),n(e)},o=async e=>{if(e.source!==r)return;let t=e.data;if(t&&t.arcadeThumb===1){if(typeof t.dataUrl!=`string`||!t.dataUrl.startsWith(`data:image/png;base64,`)||t.dataUrl.length>2e7)i({error:t.error===`no-canvas`?`no-canvas`:`failed`});else try{let e=await a(t.dataUrl);i(e===`blank`?{error:`blank`}:{file:e})}catch{i({error:`failed`})}}},s=window.setTimeout(()=>i({error:`timeout`}),t);window.addEventListener(`message`,o),r.postMessage(`arcade-capture`,`*`)})}async function s(t){await e(500),r(t),await e(2700);let n=await o(t);return`error`in n&&n.error===`blank`&&(await e(1500),n=await o(t)),n}export{s as n,n as r,o as t};