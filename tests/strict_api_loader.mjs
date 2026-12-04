// Node loader: @minecraft/server and @minecraft/server-ui become modules
// generated from the real type definitions (tests/stubs/strict_core.mjs).
import {moduleSource,MODULES} from './stubs/strict_core.mjs';
const CORE=new URL('./stubs/strict_core.mjs',import.meta.url).href;
export async function resolve(specifier,context,next){
 if(MODULES.includes(specifier))return {url:'strict-api:'+specifier,shortCircuit:true};
 return next(specifier,context);
}
export async function load(url,context,next){
 if(url.startsWith('strict-api:'))return {format:'module',source:moduleSource(url.slice('strict-api:'.length),CORE),shortCircuit:true};
 return next(url,context);
}
