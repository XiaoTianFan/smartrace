/**
 * A frame's timestamp can predate Play or a playback-rate change. This is
 * visible after a long draw on the main thread. Never charge time from
 * before the gesture, even when several old callbacks arrive in a row.
 */
export function replayClock(startMs:number) {
  let lastMs=startMs;
  return (nowMs:number)=>{
    if (nowMs<=lastMs) return 0;
    // Bound the first step after a stall or a backgrounded tab.
    const seconds=Math.min(nowMs-lastMs,100)/1000;
    lastMs=nowMs;
    return seconds;
  };
}
