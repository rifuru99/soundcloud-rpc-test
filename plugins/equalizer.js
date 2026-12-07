/**
 * @name SoundCloud Equalizer
 * @version 1.0.0
 * @description 10-band EQ for SoundCloud playback
 * @author soundcloud-rpc
 */
module.exports = {
  contentScript() {
    return `(() => {
      const KEY = 'scrpc-eq-settings-v1';
      const FREQS = [31,62,125,250,500,1000,2000,4000,8000,16000];
      const LABELS = ['31','62','125','250','500','1k','2k','4k','8k','16k'];
      const PRESETS = {
        Flat:[0,0,0,0,0,0,0,0,0,0],
        'Bass Boost':[6,5,4,2,0,0,0,0,1,2],
        Pop:[-1,1,3,4,2,0,-1,-1,1,2],
        Rock:[5,3,-2,-3,1,3,5,5,4,4],
        Jazz:[4,3,1,2,-2,-2,0,1,3,4],
        Vocal:[-3,-2,-1,1,4,4,3,2,0,-1]
      };
      if (window.__scrpcEQ?.destroy) window.__scrpcEQ.destroy();
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
      let state = {
        enabled: saved.enabled !== false,
        gains: FREQS.map((_,i) => Math.max(-12,Math.min(12,Number(saved.gains?.[i]) || 0))),
        custom: saved.custom && typeof saved.custom === 'object' ? saved.custom : {}
      };
      let audioCtx;
      const graphs = new WeakMap();
      const media = new Set();
      const save = () => localStorage.setItem(KEY,JSON.stringify(state));
      const ctx = () => audioCtx || (audioCtx = new (window.AudioContext || window.webkitAudioContext)());
      function attach(el) {
        if (!el || el.tagName !== 'AUDIO' || graphs.has(el) || !window.AudioContext && !window.webkitAudioContext) return;
        try {
          const c = ctx(), source = c.createMediaElementSource(el);
          const filters = FREQS.map((f,i) => {
            const n = c.createBiquadFilter(); n.type='peaking'; n.frequency.value=f; n.Q.value=1;
            n.gain.value=state.enabled ? state.gains[i] : 0; return n;
          });
          source.connect(filters[0]);
          filters.forEach((n,i) => n.connect(filters[i+1] || c.destination));
          graphs.set(el,filters); media.add(el);
          el.addEventListener('play',() => c.resume().catch(()=>{}));
        } catch(e) { console.warn('[scrpc-eq] audio attach failed',e); }
      }
      function apply() {
        media.forEach(el => {
          const filters=graphs.get(el); if (!filters) return;
          filters.forEach((f,i) => f.gain.setTargetAtTime(state.enabled?state.gains[i]:0,ctx().currentTime,.02));
        });
      }
      document.querySelectorAll('audio').forEach(attach);
      const observer = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
        if(n.nodeType!==1)return; if(n.tagName==='AUDIO')attach(n);
        n.querySelectorAll?.('audio').forEach(attach);
      })));
      observer.observe(document.documentElement,{childList:true,subtree:true});
      document.addEventListener('play',e=>attach(e.target),true);

      const host=document.createElement('div');
      host.id='scrpc-equalizer-widget';
      host.style.cssText='position:fixed;right:18px;bottom:85px;z-index:2147483647';
      const shadow=host.attachShadow({mode:'open'});
      shadow.innerHTML=`
        <style>
          *{box-sizing:border-box;font:12px Arial,sans-serif}button,select{cursor:pointer}
          .open{background:#ff5500;color:white;border:0;border-radius:20px;padding:9px 15px;font-weight:bold;box-shadow:0 2px 12px #0005}
          .panel{display:none;position:absolute;right:0;bottom:44px;width:min(420px,calc(100vw - 28px));padding:15px;border-radius:12px;background:#202020;color:#eee;box-shadow:0 8px 35px #0009;border:1px solid #444}
          .panel.show{display:block}.top,.actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}
          .title{font-size:15px;font-weight:bold}.btn,select{background:#333;color:#eee;border:1px solid #555;border-radius:6px;padding:7px}
          .power.on{color:#ff7a35;border-color:#ff5500}.bands{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}
          .band{text-align:center;min-width:0}.value{font-size:9px;color:#ddd;height:15px}
          .sliderbox{height:130px;display:flex;align-items:center;justify-content:center}
          input[type=range]{width:112px;transform:rotate(-90deg);accent-color:#ff5500}
          .freq{font-size:9px;color:#aaa;margin-top:3px}.actions{margin-top:13px;margin-bottom:0}
          .status{color:#aaa;font-size:10px;margin-top:9px}
          @media(max-width:380px){.panel{padding:10px}.bands{gap:1px}input[type=range]{width:90px}}
        </style>
        <button class="open">EQ</button>
        <section class="panel" aria-label="Equalizer">
          <div class="top"><span class="title">10-Band Equalizer</span><button class="btn power">ON</button></div>
          <div class="actions"><select class="preset"></select><button class="btn save">Save</button><button class="btn reset">Reset</button></div>
          <div class="bands">${FREQS.map((f,i)=>`<label class="band" data-i="${i}"><div class="value">0.0 dB</div><div class="sliderbox"><input type="range" min="-12" max="12" step=".5" value="0" aria-label="${f} Hz"></div><div class="freq">${LABELS[i]}</div></label>`).join('')}</div>
          <div class="status">Changes are saved automatically.</div>
        </section>`;
      (document.body || document.documentElement).appendChild(host);
      const $ = s => shadow.querySelector(s), panel=$('.panel'), preset=$('.preset');
      function presets(){return {...PRESETS,...state.custom};}
      function render(){
        $('.power').textContent=state.enabled?'ON':'OFF'; $('.power').classList.toggle('on',state.enabled);
        preset.innerHTML=Object.keys(presets()).map(n=>'<option></option>').join('');
        [...preset.options].forEach((o,i)=>{o.value=Object.keys(presets())[i];o.textContent=o.value;});
        if(!Object.keys(presets()).includes(state.selected)) state.selected='Custom';
        if(state.selected==='Custom'){const o=document.createElement('option');o.value='Custom';o.textContent='Custom';preset.append(o);}
        preset.value=state.selected || 'Flat';
        shadow.querySelectorAll('.band').forEach((row,i)=>{
          row.querySelector('input').value=state.gains[i];
          row.querySelector('input').disabled=!state.enabled;
          row.querySelector('.value').textContent=(state.gains[i]>0?'+':'')+state.gains[i].toFixed(1)+' dB';
        });
      }
      $('.open').addEventListener('click',()=>panel.classList.toggle('show'));
      $('.power').addEventListener('click',()=>{state.enabled=!state.enabled;save();apply();render();});
      preset.addEventListener('change',()=>{const p=presets()[preset.value];if(!p)return;state.gains=p.slice();state.selected=preset.value;save();apply();render();});
      shadow.querySelectorAll('.band input').forEach(input=>input.addEventListener('input',()=>{
        const i=Number(input.closest('.band').dataset.i);state.gains[i]=Number(input.value);state.selected='Custom';save();apply();render();
      }));
      $('.reset').addEventListener('click',()=>{state.gains=PRESETS.Flat.slice();state.selected='Flat';save();apply();render();});
      $('.save').addEventListener('click',()=>{
        const name=prompt('Preset name?');if(!name?.trim())return;
        const n=name.trim().slice(0,30);if(PRESETS[n]){ $('.status').textContent='That name is reserved.';return;}
        state.custom[n]=state.gains.slice();state.selected=n;save();render();
      });
      render();
      window.__scrpcEQ={destroy(){
        observer.disconnect();host.remove();media.clear();
        document.removeEventListener('play',()=>{},true);
        try{audioCtx?.close();}catch{}
        delete window.__scrpcEQ;
      }};
    })();`;
  }
};
