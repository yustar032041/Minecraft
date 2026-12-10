// 天蓋戦争の試験用ローダー：@minecraft/server を地形つきの模擬ワールドに差し替える。
export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@minecraft/server') return { url: new URL('./stubs/tengai_world.mjs', import.meta.url).href, shortCircuit: true };
  if (specifier === '@minecraft/server-ui') return { url: new URL('./stubs/edition_server_ui.mjs', import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
