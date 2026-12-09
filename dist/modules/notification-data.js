// Optional notification data must never require network access while offline.
export async function fetchNotificationJSON(url){
 if(globalThis.navigator?.onLine===false){
  const saved=await globalThis.caches?.match(url.href);
  if(!saved?.ok)throw Error('Notification data unavailable offline');
  return saved.json();
 }
 const controller=new AbortController();
 let timer;
 try{
  return await Promise.race([
   (async()=>{
    const response=await fetch(url,{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error('HTTP '+response.status);
    return response.json();
   })(),
   new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Notification request timed out'));},3000);})
  ]);
 }finally{clearTimeout(timer);}
}
