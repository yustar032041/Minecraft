// Edition switch. The repository copy is the complete pack (every feature on).
// tools/build_editions.py rewrites this file inside single-feature editions so
// that disabled systems are never set up and their menu entries stay hidden.
export const EDITION={id:'full',name:'8界風記 完成版',features:['combat','gear','realms','town','war']};
const enabled=new Set(EDITION.features);
export function hasFeature(name){return enabled.has(name);}
// A harmless stand-in for a system whose feature is disabled: every property is
// another stand-in, every call returns undefined, and it is never awaited.
const inert=new Proxy(function(){},{
 get:(_t,key)=>key===Symbol.toPrimitive?()=>'':key==='then'||typeof key==='symbol'?undefined:inert,
 apply:()=>undefined,
 has:()=>false
});
export const INERT=inert;
export function gate(name,setup){return enabled.has(name)?setup():inert;}
