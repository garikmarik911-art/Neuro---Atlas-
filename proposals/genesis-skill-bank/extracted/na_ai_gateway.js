// Extracted verbatim from Neuro---Atlas-/BrainTripleView_v193.html (commit 25b284d), module 02_ai

/* 02_ai — единый шлюз к ИИ (claude.use('sample')), v192.
   Зачем: раньше 6 модулей звали модель каждый по-своему — без таймаута (зависший ответ навсегда блокировал кнопку),
   с разными текстами ошибок и без защиты от повторных нажатий (каждое — платный запрос зрителя).
   API: __NR_AI.available() → Promise<bool>; __NR_AI.ask(prompt,{json,tier,timeout,onText,cache,key}) → Promise<{text}|object>;
        ошибки — {code}: unavailable | not_granted | rate_limited | timeout | cancelled | busy | shape | error;
        __NR_AI.message(code) — понятный текст по-русски; __NR_AI.stats() — счётчики для Штаба.
   Контракт рантайма 0.2.63: window.claude несёт только use(); use() может вернуть null; согласие спрашивается при первом вызове. */
(function(){
  'use strict';
  if(window.__NR_AI)return;
  var cached=null,inflight={},ST={calls:0,ok:0,fail:0,timeouts:0,last:null};
  /* use(): успешный sample кешируется; null → unavailable; отказ (not_granted и др.) пробрасывается с кодом; зависший use() ограничен 15 с и сбрасывает кеш */
  function getSample(){
    if(!(window.claude&&typeof window.claude.use==='function'))return Promise.resolve(null);
    if(!cached){var tm=0;cached=Promise.race([Promise.resolve().then(function(){return window.claude.use('sample')}),new Promise(function(r){tm=setTimeout(function(){r(null)},15000)})])
      .then(function(s){clearTimeout(tm);if(!s)cached=null;return s||null},function(e){clearTimeout(tm);cached=null;throw norm(e)})}
    return cached}
  function norm(e){var c=e&&e.code;if(c==='not_granted'||c==='rate_limited'||c==='cancelled'||c==='timeout'||c==='unavailable'||c==='busy'||c==='shape')return {code:c,message:e.message||''};return {code:'error',message:(e&&e.message)||String(e||'')}}
  function parseJSON(t){t=String(t||'').trim().replace(/^```[a-zA-Z]*\s*/,'').replace(/```\s*$/,'').trim();try{return JSON.parse(t)}catch(e){}
    var i=t.indexOf('{'),j=t.lastIndexOf('}');if(i>=0&&j>i){try{return JSON.parse(t.slice(i,j+1))}catch(e){}}throw {code:'shape'}}
  /* таймаут считается от первого вызова модели (окно согласия зрителя не съедает время); по умолчанию 75 с, JSON на default-уровне — 120 с */
  function ask(prompt,o){o=o||{};var key=o.key||null;
    if(key&&inflight[key])return Promise.reject({code:'busy'});
    var ms=o.timeout||(o.json&&o.tier!=='quick'?120000:75000),ac=typeof AbortController==='function'?new AbortController():null,done=false;
    ST.calls++;
    var r=getSample().then(function(sample){
      if(!sample)throw {code:'unavailable'};
      var opt={};if(o.tier)opt.modelTier=o.tier;if(o.cache===false)opt.cache=false;if(ac)opt.signal=ac.signal;
      if(o.onText)opt.onText=function(x){if(!done)try{o.onText(x&&x.text||'')}catch(e){}};
      var call=o.json?(sample.json?sample.json(prompt,opt):sample(prompt,opt).then(function(r){return parseJSON(r&&r.text)})):sample(prompt,opt).then(function(r){if(!r||!r.text)throw {code:'shape'};return r});
      var timer=0,t=new Promise(function(_,rej){timer=setTimeout(function(){ST.timeouts++;try{ac&&ac.abort()}catch(e){}rej({code:'timeout'})},ms)});
      return Promise.race([call,t]).then(function(v){clearTimeout(timer);return v},function(e){clearTimeout(timer);throw e})
    }).then(function(v){done=true;ST.ok++;ST.last={t:Date.now(),ok:true};return v},function(e){done=true;var n=norm(e);ST.fail++;ST.last={t:Date.now(),ok:false,code:n.code};throw n});
    if(key){inflight[key]=1;r.then(function(){delete inflight[key]},function(){delete inflight[key]})}
    return r}
  var MSG={unavailable:'ИИ недоступен здесь: он работает только в опубликованной версии с доступом к Claude. Ничего не отправлено.',
    not_granted:'Доступ к Claude не разрешён. Ничего не отправлено.',rate_limited:'Слишком много запросов. Подождите минуту.',
    timeout:'Claude не ответил вовремя. Попробуйте ещё раз.',cancelled:'Отменено.',busy:'Запрос уже выполняется.',
    shape:'Ответ не прошёл проверку формата. Попробуйте ещё раз.',error:'Не удалось получить ответ. Попробуйте ещё раз.'};
  window.__NR_AI={version:1,ask:ask,available:function(){return getSample().then(function(s){return !!s})},
    message:function(c){return MSG[c]||MSG.error},stats:function(){return JSON.parse(JSON.stringify(ST))},
    parseJSON:parseJSON,_reset:function(){cached=null;inflight={}}};
})();

