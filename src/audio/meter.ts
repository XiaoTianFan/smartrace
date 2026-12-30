/** Observe the post-fader signal only for the lifetime of an open mixer.
 * The stereo splitter sits on a side branch, never on the audible path. */
export type LevelSink=(left:number,right:number)=>void;
export type WatchLevels=(display:LevelSink)=>(()=>void)|undefined;

export function monitorOutput(context:AudioContext,source:GainNode,display:LevelSink){
  const split=context.createChannelSplitter(2);
  const left=context.createAnalyser(),right=context.createAnalyser();
  // One overlapping time window at 20 Hz. Read time-domain samples only.
  const count=Math.max(512,2**Math.ceil(Math.log2(context.sampleRate*.05)));
  left.fftSize=right.fftSize=count;
  const samples=new Float32Array(count);
  split.connect(left,0);
  split.connect(right,1);
  source.connect(split);
  function level(channel:AnalyserNode,previous:number){
    channel.getFloatTimeDomainData(samples);
    let peak=0;
    for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));
    // Show the top 48 dB. Instant attack, 24 dB/s release.
    const value=peak>0?Math.min(1,1+Math.log10(peak)*20/48):0;
    return Math.max(0,previous-.025,value);
  }
  let l=0,r=0;
  const timer=setInterval(()=>{
    l=level(left,l);r=level(right,r);
    display(l,r);
  },50);
  return ()=>{
    clearInterval(timer);
    // A session that failed during playback can already be disconnected.
    try{source.disconnect(split)}catch{/* Already closed. */}
    split.disconnect();
  };
}
