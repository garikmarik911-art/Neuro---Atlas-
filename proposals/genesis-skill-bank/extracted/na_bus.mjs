// Extracted verbatim from Neuro---Atlas-/BrainTripleView_v193.html (commit 25b284d), module 93_hq: event bus part only.
// Inner 8 lines byte-identical; the wrapper lines "export function createBus(){" and "return BUS;}" are added by the bank (source: IIFE + window.__NR_BUS).
// Chain-runner/UI code of 93_hq is app-specific and NOT extracted.
export function createBus(){
  var subs=[],HIST=[],seq=0,CH={},chainSeq=0,off=false;
  function fnv(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return ('0000000'+h.toString(16)).slice(-8)}
  function emit(topic,data,cause,chain){var e={id:++seq,ts:Date.now(),topic:topic,data:data==null?null:data,cause:cause||null,chain:chain||null};HIST.push(e);if(HIST.length>300)HIST.shift();
    subs.slice().forEach(function(s){if(s.t==='*'||s.t===topic||(s.t.slice(-1)==='*'&&topic.indexOf(s.t.slice(0,-1))===0))try{s.f(e)}catch(x){}});return e}
  function on(t,f){var s={t:t,f:f};subs.push(s);return function(){var i=subs.indexOf(s);if(i>=0)subs.splice(i,1)}}
  var BUS={version:1,emit:emit,on:on,history:function(n){return n?HIST.slice(-n):HIST.slice()},hash:fnv,count:function(){return seq}};
  return BUS;
}
