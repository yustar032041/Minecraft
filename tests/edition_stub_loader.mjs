export async function resolve(specifier,context,nextResolve){
 if(specifier==='@minecraft/server')return {url:new URL('./stubs/edition_server.mjs',import.meta.url).href,shortCircuit:true};
 if(specifier==='@minecraft/server-ui')return {url:new URL('./stubs/edition_server_ui.mjs',import.meta.url).href,shortCircuit:true};
 return nextResolve(specifier,context);
}
