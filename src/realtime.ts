import type {RealtimeChannel,SupabaseClient} from '@supabase/supabase-js';
/** One private channel per active session; late auth/subscription callbacks are ignored after cleanup. */
export function startBandRealtime(client:SupabaseClient, token:string, refresh:()=>void, status:(value:string)=>void):()=>void {
 let active=true;
 const channel:RealtimeChannel=client.channel('jband-changes',{config:{private:true}}).on('broadcast',{event:'changed'},()=>{if(active)refresh()});
 client.realtime.setAuth(token).then(()=>{if(active)channel.subscribe(s=>{if(!active)return;status(s);if(s==='SUBSCRIBED')refresh()})}).catch(()=>{if(active)status('CHANNEL_ERROR')});
 return ()=>{if(!active)return;active=false;void client.removeChannel(channel)};
}
/** Coalesce overlapping invalidations, suppress superseded results and invalidate in-flight work on logout. */
export function createRefreshCoordinator<T>(fetchData:()=>Promise<T>,apply:(value:T)=>void,fail:(error:unknown)=>void){
 let generation=0,version=0,job:Promise<void>|null=null;
 function request():Promise<void>{
  version++;
  if(job)return job;
  const mine=++generation;
  const run=async()=>{while(mine===generation){const current=version;try{const data=await fetchData();if(mine!==generation)return;if(current===version)apply(data)}catch(error){if(mine!==generation)return;if(current===version)fail(error)}if(current===version)return}};
  const pending=run().finally(()=>{if(mine===generation)job=null});job=pending;return pending;
 }
 function cancel(){generation++;job=null}
 return {request,cancel};
}
