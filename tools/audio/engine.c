// SmartRace stereo replay mixer. One instance per active AudioContext.
// Fixed memory, no imports or heap. Frequencies and time constants are in
// physical units, independent of render quantum, display and replay rate.
typedef unsigned int u32;
typedef unsigned char u8;
typedef signed short i16;
#define API(name) __attribute__((export_name(#name)))
#define INLINE static inline __attribute__((always_inline))
#define BLOCK 2048
#define DELAY 32768
#define PI2 6.283185307179586f

enum { FORMULA, GT, CUP, SCRUB, ROTOR, ROAD, CROWD, UP, DOWN, OVERRUN, AIR, STONES, CLIPS };
typedef struct { const i16 *pcm; u32 n; float rate; } Region;
typedef struct { u8 name[8]; u32 rate,frames; } Entry;
typedef struct {
  float speed,rpm,gas,brake,scrub,weight,spin;
  float paintL,paintR,ribL,ribR,gritL,gritR,rubberL,rubberR;
  float standL,standR,wallL,wallR,echoL,echoR;
  float rival,rivalRpm,pan,load;
  float cabin,wind,exhaust,distance,orientation,across;
  float motor,contact,air,opponent;
} Mix;
static union { u32 words[262144]; u8 bytes[1048576]; } bank;
static Region clip[CLIPS];
static float busL[BLOCK],busR[BLOCK];
static float history[DELAY];
static float sr,dt,highest,fadeRate;
static int voice,gear,active,reset;
static u32 randomState=0xba47cb1u;
static Mix live,goal;
static struct {
  float angle,rivalAngle,gearbox,turbine,brakeTone,boost,dump;
  float scrub,road,disc,rib,crowd,clack,lift,buffet,stones,rivalLow;
  float shiftAge,sinceLift,overrun,pressure,pop,noise,match,clutch;
  float frontJoint,rearJoint;
  float driveLow,driveMid,intake,driveDC,padLow,burn;
  float ambientL,ambientR,windL,windR,windLF,rollingL,rollingR;
  float earL,earR,crackle,surfaceL,surfaceR,delayL,delayR;
  float highpassL,highpassR,prevL,prevR;
  float stale,timeout,gate,blend;
  int firing,up;
  u32 written,cursor;
} s;

INLINE float min(float a,float b){return a<b?a:b;}
INLINE float max(float a,float b){return a>b?a:b;}
INLINE float sat(float a){return min(1,max(0,a));}
INLINE float absolute(float a){return __builtin_fabsf(a);}
INLINE float lerp(float a,float b,float t){return a+(b-a)*t;}
INLINE float follow(float *p,float x,float f){return *p+=f*(x-*p);}
// WASM preserves subnormal values. Let a decay end at -220 dBFS so the
// player does not spend time on an inaudible tail for the rest of a lap.
INLINE float quiet(float x){return absolute(x)<1e-11f?0.f:x;}
INLINE float seconds(float t,float step){return step/(t+step);}
INLINE float cutoff(float hz){return seconds(1/(PI2*hz),dt);}
INLINE float wrap(float t,float n){return t>=n?t-n:t;}
INLINE float unitPhase(float t){return t-(int)t;}
INLINE float wave(float t){
  float x=unitPhase(t)-.5f;
  float v=16*x*(absolute(x)-.5f);
  return v*(.775f+.225f*absolute(v));
}
INLINE float randomBipolar(void){
  randomState^=randomState<<13;randomState^=randomState>>17;randomState^=randomState<<5;
  return (float)(int)randomState*(1.0f/2147483648.0f);
}
INLINE float soft(float x){
  // Transparent to -3 dBFS, then a continuous knee with unit slope.
  float a=absolute(x);
  if(a<=.70f)return x;
  float d=a-.70f;
  float limited=.70f+.266f*d/(d+.266f);
  return x<0?-limited:limited;
}
INLINE float sample(const Region *r,float p){
  u32 i=(u32)p;
  return lerp(r->pcm[i],r->pcm[i+1==r->n?0:i+1],p-i)*(1.f/32768);
}
INLINE float motorSample(const Region *r,float p){
  // Four-point interpolation keeps the order-tracked high partials
  // stable through pitch bends and the torque interruption.
  u32 i=(u32)p, j=i+1==r->n?0:i+1;
  float t=p-i;
  float a=r->pcm[i?i-1:r->n-1],b=r->pcm[i],c=r->pcm[j],d=r->pcm[j+1==r->n?0:j+1];
  return (b+.5f*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a))))*(1.f/32768);
}
INLINE float delayRead(float lag){
  if(lag>=s.written)return 0;
  int pos=(int)lag;
  return lerp(history[(s.cursor-pos)&(DELAY-1)],history[(s.cursor-pos-1)&(DELAY-1)],lag-pos);
}

API(data) u32 data(void){return (u32)bank.bytes;}
API(capacity) u32 capacity(void){return sizeof(bank);}
API(left) u32 left(void){return (u32)busL;}
API(right) u32 right(void){return (u32)busR;}
API(init) int init(u32 size,float sampleRate){
  if(size<8+sizeof(Entry)*CLIPS||size>sizeof(bank)||
     bank.words[0]!=0x32425253u||bank.words[1]!=CLIPS||
     !(sampleRate>=8000&&sampleRate<=192000))return 0;
  const Entry *entries=(void*)&bank.words[2];
  u32 pos=8+sizeof(Entry)*CLIPS;
  u32 packed=pos,expand=pos;
  for(u32 i=0;i<CLIPS;i++){
    u32 n=entries[i].frames,rate=entries[i].rate;
    if(n<128||n>(sizeof(bank)-pos)/2||rate<128||rate>48000)return 0;
    if(i<=CUP&&(rate>1024||n%rate||n<rate*4))return 0;
    clip[i]=(Region){(const i16*)(bank.bytes+pos),n,(float)rate};
    pos+=2*n;
    packed+=i<=CUP?2*n:n;
    if(i==CUP)expand=pos;
  }
  if(packed!=size)return 0;
  // The three angular loops are native signed PCM16. Expand the remaining
  // short effects backwards, once, with no scratch buffer on the audio thread.
  i16 table[256];
  for(int i=0;i<128;i++){
    table[i]=(i*i*32767+8064)/16129;
    table[i+128]=-table[i];
  }
  i16 *effects=(i16*)(bank.bytes+expand);
  for(int i=(int)(size-expand)-1;i>=0;i--)effects[i]=table[bank.bytes[expand+i]];
  sr=sampleRate;dt=1/sr;fadeRate=seconds(.009f,dt);
  return 1;
}

// Only an ordered packet can start a voice. A seek never fires an
// artificial gear change or carries an old wall reflection into the new lap.
API(drive) void drive(int profile,int selected,float rpm,float speed,float gas,float brake,
                      float scrub,float weight,float spin,int snap){
  const int restart=snap||profile!=voice||!active;
  reset=restart||s.stale>s.timeout;
  // A phone compiling a cold shader or running a software renderer can
  // miss several display deadlines. Allow for the last packet interval,
  // then return to the short watchdog once control updates arrive on time.
  // Pause, mute and page hide close the output gain separately.
  s.timeout=restart?.56f:min(.96f,max(max(.42f,.22f+1.6f*s.stale),s.timeout-.55f*s.stale));
  if(reset){
    voice=profile<0||profile>CUP?GT:profile;
    highest=voice==FORMULA?12100:voice==GT?7350:6480;
    s.written=0;s.shiftAge=1;s.sinceLift=1;s.overrun=0;s.pop=0;
    s.angle=0;s.rivalAngle=.418f*clip[voice].n;s.rivalLow=0;
    s.pressure=s.boost=s.dump=s.clack=s.match=s.burn=0;
    s.clutch=1;
    s.blend=0;
    active=1;
  }else{
    if(selected!=gear&&s.shiftAge>.095f){
      s.shiftAge=0;s.up=selected>gear;
      s.clack=0;
      // A small ratio change at the top of the box needs less throttle
      // to match the shafts than a drop into one of the bottom gears.
      s.match=sat(3.15f*absolute(rpm-goal.rpm)/highest+.09f);
      s.clutch=.94f+.07f*randomBipolar()+.035f*selected;
      if(s.up&&voice!=GT)s.dump=max(s.dump,s.boost*.42f);
    }
    const float release=goal.gas-gas;
    if(release>.28f){
      s.sinceLift=0;
      s.overrun=release*sat(rpm/highest);
      if(voice!=GT)s.dump=max(s.dump,s.overrun*s.boost);
    }
  }
  gear=selected;
  goal.rpm=rpm;goal.gas=gas;goal.brake=brake;goal.speed=speed;
  goal.scrub=scrub;goal.spin=spin;goal.weight=weight;
  s.stale=0;
}
// Follow the time to arrival until first contact. Complete the impulse
// on the audio clock even if an update arrives halfway through the strip.
INLINE float jointTime(float previous,float eta){
  if(reset||eta>=.42f||eta<=-.42f)return -eta;
  return previous>=0?previous:min(0,-eta);
}
API(road) void road(float paintL,float paintR,float ribL,float ribR,float gritL,float gritR,
                    float rubberL,float rubberR,float front,float rear){
  goal.paintL=paintL;goal.paintR=paintR;goal.ribL=ribL;goal.ribR=ribR;
  goal.gritL=gritL;goal.gritR=gritR;
  goal.rubberL=rubberL;goal.rubberR=rubberR;
  s.frontJoint=jointTime(s.frontJoint,front);
  s.rearJoint=jointTime(s.rearJoint,rear);
}
API(venue) void venue(float standL,float standR,float wallL,float wallR,float echoL,float echoR){
  goal.standL=standL;goal.standR=standR;goal.wallL=wallL;goal.wallR=wallR;
  goal.echoL=echoL;goal.echoR=echoR;
}
API(nearby) void nearby(float gain,float rpm,float pan,float gas){
  if(gain>0&&goal.rival==0)live.rivalRpm=rpm;
  goal.rival=gain;
  if(gain>0)goal.rivalRpm=rpm;
  goal.pan=pan;goal.load=gas;
}
API(listener) void listener(float cabin,float wind,float exhaust,float distance,float orientation,float across){
  goal.cabin=cabin;goal.wind=wind;goal.exhaust=exhaust;goal.distance=distance;goal.orientation=orientation;
  goal.across=across;
}
API(mix) void mix(float engine,float tyres,float air,float opponent){
  goal.motor=engine;goal.contact=tyres;goal.air=air;goal.opponent=opponent;
  if(reset){
    live=goal;
    s.delayL=sr*min(.105f,goal.wallL/171.5f);
    s.delayR=sr*min(.105f,goal.wallR/171.5f);
  }
}

// Smooth control-rate changes every 16 samples. RPM, hands-off fades
// and the firing impulses themselves still advance at the sample rate.
static void shape(float time){
  float pedals=seconds(.024f,time),motion=seconds(.042f,time),area=seconds(.115f,time);
  float fast=seconds(.011f,time);
#define MOVE(key,curve) live.key=quiet(live.key+curve*(goal.key-live.key))
  MOVE(speed,pedals);MOVE(gas,pedals);MOVE(brake,pedals);MOVE(scrub,motion);
  MOVE(weight,motion);MOVE(spin,pedals);
  MOVE(paintL,fast);MOVE(paintR,fast);MOVE(ribL,fast);MOVE(ribR,fast);
  MOVE(rubberL,pedals);MOVE(rubberR,pedals);
  MOVE(gritL,pedals);MOVE(gritR,pedals);MOVE(standL,area);MOVE(standR,area);
  MOVE(wallL,motion);MOVE(wallR,motion);MOVE(echoL,motion);MOVE(echoR,motion);
  MOVE(rival,pedals);MOVE(rivalRpm,pedals);MOVE(pan,motion);MOVE(load,motion);
  MOVE(cabin,area);MOVE(wind,area);MOVE(exhaust,area);MOVE(distance,area);MOVE(orientation,area);MOVE(across,area);
  MOVE(motor,fast);MOVE(contact,fast);MOVE(air,fast);MOVE(opponent,fast);
#undef MOVE
  s.boost=quiet(follow(&s.boost,live.gas*live.rpm/highest,seconds(.18f,time)));
  s.dump=quiet(s.dump*(1-seconds(.093f,time)));
  s.overrun=quiet(s.overrun*(1-seconds(.129f,time)));
  s.pop=quiet(s.pop);
  s.crackle=quiet(s.crackle);
  s.gate=quiet(s.gate);
  s.earL=quiet(s.earL);s.earR=quiet(s.earR);
  s.highpassL=quiet(s.highpassL);s.highpassR=quiet(s.highpassR);
  s.ambientL=quiet(s.ambientL);s.ambientR=quiet(s.ambientR);
  if(s.sinceLift<.44f&&s.sinceLift>.028f&&s.overrun>.065f){
    if(randomBipolar()>1-time*(voice==GT?56:25)*s.overrun)
      s.pop=lerp(.3f,1,absolute(randomBipolar()))*s.overrun;
  }
  s.shiftAge=min(s.shiftAge+time,1);s.sinceLift=min(s.sinceLift+time,1);
  s.stale+=time;
}

// Seven flush courses of brick. The footprint filters the leading and
// trailing edges. A short low-frequency tail travels through the suspension.
INLINE float brick(float t,float speed,float noise){
  if(t<0)return 0;
  float course=t*speed*(1.f/.1306f);
  float pressure=sat(course)*sat(7-course);
  float decay=sat(1-18*t);
  return pressure*(.068f*wave(course)+.092f*noise)+decay*decay*.116f*wave(t*76);
}

API(render) void render(u32 count){
  if(count>BLOCK||!active)return;
  const Region *motor=clip+voice,*tyre=clip+SCRUB,*disc=clip+ROTOR;
  const Region *roadbed=clip+ROAD,*crowd=clip+CROWD;
  const Region *lift=clip+OVERRUN,*flow=clip+AIR,*gravel=clip+STONES;
  const int hybrid=voice==FORMULA,v8=voice==GT;
  const float cylinders=hybrid?6:v8?8:4;
  const float stateHp=cutoff(29),treadLp=cutoff(1550),intakeLp=cutoff(v8?810:1210);
  const float fireFall=seconds(v8?.00115f:.00074f,dt);
  const float windLp=cutoff(480),roadLp=cutoff(112);
  const float inverseCycle=1/motor->rate;
  static const float bankPressure[8]={1.f,.72f,.69f,1.07f,.66f,1.12f,.99f,.71f};
  for(u32 begin=0;begin<count;begin+=16){
    const u32 end=begin+16>count?count:begin+16;
    shape((end-begin)*dt);
    const float v=live.speed,pace=sat(v/82),rolling=sat(v*.12f);
    const float speed2=pace*pace,rev=live.rpm/highest;
    const float cavity=live.cabin,r=s.shiftAge,shiftWidth=hybrid?.038f:v8?.062f:.088f;
    const float cut=s.up?sat((shiftWidth-r)*67)*sat(143*r):0;
    const float blip=s.up?0:sat(r*41)*sat((.088f+.049f*s.match-r)*12);
    const float gas=max(live.gas*(1-.76f*cut),blip*(.39f+.46f*s.match));
    const float rpmStep=seconds(r<.032f?.018f:.024f,dt);
    const float target=goal.rpm*(1+(.011f+.034f*s.match)*blip-.005f*cut);
    const float throttle=sat(.17f+.87f*gas);
    const float engineLp=cutoff(1250+(hybrid?3850:5860)*throttle);
    const float earLp=cutoff(13500-8760*cavity);
    const float orient=live.orientation;
    const float loadL=1-.32f*live.weight,loadR=1+.32f*live.weight;
    const float bl=live.echoL,br=live.echoR;
    const float echoL=(.08f+bl*.63f)/(1+.043f*live.wallL);
    const float echoR=(.08f+br*.63f)/(1+.043f*live.wallR);
    const float lagL=sr*min(.105f,live.wallL/171.5f),lagR=sr*min(.105f,live.wallR/171.5f);
    const float air=live.wind*(.2f*pace+.8f*speed2)*live.air;
    const float grip=rolling*(.074f+.284f*pace);
    const float gripL=grip*(1.22f-.82f*live.rubberL);
    const float gripR=grip*(1.22f-.82f*live.rubberR);
    float front=s.frontJoint,rear=s.rearJoint;
    const int strike=front>-.42f&&front<.33f,trail=rear>-.42f&&rear<.33f;
    if(strike)s.frontJoint+=(end-begin)*dt;
    if(trail)s.rearJoint+=(end-begin)*dt;
    const int courses=(strike&&front>-.002f)||(trail&&rear>-.002f);
    const float brake=__builtin_sqrtf(live.brake)*rolling;
    const float skid=rolling*(.416f*live.scrub+.22f*live.spin);
    const float crowdGain=live.air*(.268f-.14f*cavity);
    const float driveGain=live.motor*(.68f+.49f*rev)*(.48f+.62f*gas)*(.92f+.13f*live.exhaust)*(hybrid?.844f:1);
    const float roadStep=(.40f+pace*.99f)*roadbed->rate*dt;
    const float scrubStep=(.69f+pace*.23f+.28f*live.scrub+.1f*live.spin)*tyre->rate*dt;
    const float discStep=(.72f+.83f*pace)*disc->rate*dt;
    const float nearGain=live.rival*live.opponent*(.38f+.48f*live.load);
    const float audienceStep=crowd->rate*dt;
    const float windStep=(.74f+.41f*pace)*flow->rate*dt;
    const float gritStep=(.58f+.61f*pace)*gravel->rate*dt;
    const float bark=(hybrid?.13f:.077f)*gas+.19f*rolling*rev*(1-gas)+.29f*s.overrun;
    const float raceLp=cutoff(2470+700*live.rival);
    const float popDecay=seconds(.017f,dt);
    const float reach=sat(.94f-.29f*cavity);
    const float gearTone=.008f+.012f*(1-gas)+.004f*cavity;
    const float nearSide=.19f*live.across;
    const float whirr=hybrid?.0042f:v8?0:.0062f;
    const Region *shift=&clip[s.up?UP:DOWN];

    for(u32 i=begin;i<end;i++){
      float white=randomBipolar(),other=randomBipolar();
      float rpm=follow(&live.rpm,target,rpmStep);
      const float turn=rpm*dt/120.f;
      const float crank=unitPhase(s.angle*inverseCycle);
      const int ignition=(int)(crank*cylinders);
      if(ignition!=s.firing){
        s.firing=ignition;
        s.pressure=(v8?bankPressure[ignition]:hybrid&&(ignition&1)?.68f:1)*(.986f+.089f*white);
      }
      const float combustion=s.pressure;
      s.pressure*=1-fireFall;
      const float raw=motorSample(motor,s.angle);
      // The irregular combustion energy and turbo pressure are coupled
      // to load. A real recorded cycle supplies the broadband harmonics.
      const float jitter=follow(&s.noise,white,windLp);
      s.angle=wrap(s.angle+turn*motor->rate*(1+jitter*(.007f+.017f*(1-gas))),motor->n);
      const float body=follow(&s.driveLow,raw,intakeLp);
      const float high=raw-body;
      const float order=wave(crank*(v8?3:hybrid?3:2));
      const float harmonics=wave(crank*(v8?5:hybrid?2:4));
      // Unequal banks and intake resonance give the six some low orders
      // beneath the high exhaust note. Lift-off removes these progressively.
      const float throat=follow(&s.burn,white,cutoff(870));
      float drive=body*((hybrid?.74f:.95f)+.21f*live.exhaust)+high*(.32f+(hybrid?.56f:.79f)*gas)
        +order*(v8?.072f:hybrid?.096f:.048f)+(hybrid?.059f:.034f)*harmonics
        +throat*(.055f+.13f*combustion)*gas
        +(.114f+.094f*live.exhaust)*combustion;
      drive-=follow(&s.driveDC,drive,stateHp);
      drive=follow(&s.driveMid,drive,engineLp);
      drive=drive/(1+.27f*absolute(drive));
      s.gearbox=unitPhase(s.gearbox+turn*(hybrid?12.5f:v8?21:16.5f));
      s.turbine=unitPhase(s.turbine+dt*(1130+2420*s.boost));
      float mechanical=gearTone*wave(s.gearbox)*(1-.59f*cut)+whirr*s.boost*wave(s.turbine);
      // Dog engagement, throttle cut, intake release and exhaust afterfire.
      if(s.clack<shift->n&&r<.28f){
        mechanical+=sample(shift,s.clack)*(.204f+.085f*cavity)*(.84f+.23f*s.match);
        s.clack+=s.clutch*(hybrid?1.69f:v8?1.42f:1.20f)*shift->rate*dt;
      }
      const float flutter=wave(16*s.sinceLift+1.3f*s.dump);
      const float hiss=white-follow(&s.intake,white,treadLp);
      mechanical+=hiss*((v8?.009f:.017f)*s.boost+.070f*s.dump*(1+.45f*flutter));
      if(s.pop!=0||s.crackle!=0){
        s.pop*=1-popDecay;
        mechanical+=follow(&s.crackle,white*s.pop,treadLp)*1.04f;
      }
      const float tail=bark*sample(lift,s.lift)*(.72f+.57f*live.exhaust);
      s.lift=wrap(s.lift+lift->rate*dt*(.22f+rpm*.000127f),lift->n);
      const float motorDry=drive*driveGain+(mechanical+tail)*live.motor;
      float rival=0;
      if(nearGain>.0001f){
        // Decorrelate the rival at identical RPM and roll off its highs
        // to keep the cockpit car localised during a close comparison.
        const float far=sample(motor,s.rivalAngle);
        rival=follow(&s.rivalLow,far,raceLp)*nearGain*.69f;
        s.rivalAngle=wrap(s.rivalAngle+motor->rate*dt*live.rivalRpm*(1+.016f*jitter)/120.f,motor->n);
      }
      // Two disjoint positions in each bed keep a broad stereo image.
      const float asphaltL=sample(roadbed,s.road),asphaltR=sample(roadbed,wrap(s.road+roadbed->n*.429f,roadbed->n));
      s.road=wrap(s.road+roadStep,roadbed->n);
      const float scrapeL=sample(tyre,s.scrub),scrapeR=sample(tyre,wrap(s.scrub+tyre->n*.338f,tyre->n));
      s.scrub=wrap(s.scrub+scrubStep,tyre->n);
      const float pad=sample(disc,s.disc);
      s.disc=wrap(s.disc+discStep,disc->n);
      s.brakeTone=unitPhase(s.brakeTone+dt*(1073+v*6.6f+live.brake*103+26*jitter));
      const float bite=sat((goal.brake-live.brake)*2.5f);
      const float scrape=pad-follow(&s.padLow,pad,cutoff(525));
      const float braking=brake*((pad*.34f+scrape*.265f)*(1+.4f*bite)
        +(white+other)*(.014f+.015f*bite)+wave(s.brakeTone)*(.014f+.025f*absolute(pad)));
      // A kerb strike follows the car's speed across the teeth. The
      // gravel and grass layer depends on the wheel's actual footprint.
      s.rib=unitPhase(s.rib+v*dt/1.025f);
      const float thump=wave(s.rib)+.43f*wave(s.rib*2);
      const float bedL=follow(&s.rollingL,white,roadLp);
      const float bedR=follow(&s.rollingR,other,roadLp);
      const float rumbleL=follow(&s.surfaceL,thump*.20f+white*.11f,treadLp);
      const float rumbleR=follow(&s.surfaceR,thump*.20f+other*.11f,treadLp);
      float stonesL=0,stonesR=0;
      if(live.gritL+live.gritR>.001f){
        stonesL=sample(gravel,s.stones);
        stonesR=sample(gravel,wrap(s.stones+gravel->n*.373f,gravel->n));
        s.stones=wrap(s.stones+gritStep,gravel->n);
      }
      const float textureL=live.paintL*(.21f*asphaltL+.035f*white)+live.ribL*rumbleL+
          live.gritL*(bedL+.04f*white+.56f*stonesL);
      const float textureR=live.paintR*(.21f*asphaltR+.035f*other)+live.ribR*rumbleR+
          live.gritR*(bedR+.04f*other+.56f*stonesR);
      float impact=braking;
      if(courses){
        const float t=(i-begin)*dt;
        impact+=rolling*(brick(front+t,v,white)+.83f*brick(rear+t,v,other));
      }
      const float contactL=live.contact*(impact+.92f*loadL*(gripL*(asphaltL+bedL)+skid*scrapeL+textureL*rolling));
      const float contactR=live.contact*(impact+.92f*loadR*(gripR*(asphaltR+bedR)+skid*scrapeR+textureR*rolling));
      const float audienceL=sample(crowd,s.crowd);
      const float audienceR=sample(crowd,wrap(s.crowd+.408f*crowd->n,crowd->n));
      s.crowd=wrap(s.crowd+audienceStep,crowd->n);
      const float buffet=follow(&s.windLF,white,cutoff(58))+.71f*sample(flow,s.buffet);
      s.buffet=wrap(s.buffet+windStep,flow->n);
      const float windL=(follow(&s.windL,white,windLp)+white*.091f+buffet)*air*.37f;
      const float windR=(follow(&s.windR,other,windLp)+other*.091f+buffet)*air*.37f;
      float outsideL=contactL+live.standL*crowdGain*audienceL+windL;
      float outsideR=contactR+live.standR*crowdGain*audienceR+windR;

      // Physical two-way reflection distance. Rate-limit moving taps to
      // avoid pitch jumps at the end of a concrete wall.
      s.delayL+=min(.062f,max(-.062f,(lagL-s.delayL)*.0018f));
      s.delayR+=min(.062f,max(-.062f,(lagR-s.delayR)*.0018f));
      const float reflectedL=follow(&s.ambientL,delayRead(s.delayL),cutoff(3620));
      const float reflectedR=follow(&s.ambientR,delayRead(s.delayR),cutoff(3370));
      const float cabinL=delayRead(sr*.0037f),cabinR=delayRead(sr*.0049f);
      history[s.cursor]=motorDry+.22f*(contactL+contactR)+rival*.37f+
        .27f*(reflectedL*echoL+reflectedR*echoR);
      s.cursor=(s.cursor+1)&(DELAY-1);
      if(s.written<DELAY)s.written++;
      outsideL+=reflectedL*echoL*reach*live.air+cabinL*cavity*.19f;
      outsideR+=reflectedR*echoR*reach*live.air+cabinR*cavity*.19f;
      const float center=.5f*(outsideL+outsideR);
      // As the listener moves broadside, induction and tailpipe move
      // apart. Retain the diffuse field when the track is edge-on.
      const float side=.45f*orient*(outsideL-outsideR)+.31f*live.across*(windL-windR)
         +nearSide*(drive*driveGain-mechanical*live.motor);
      const float direct=live.distance*motorDry;
      const float left=direct+center+side+rival*(1-.85f*live.pan);
      const float right=direct+center-side+rival*(1+.85f*live.pan);
      const float farL=follow(&s.earL,left,earLp);
      const float farR=follow(&s.earR,right,earLp);
      // Prevent stuck throttle if an interrupted tab stops supplying frames.
      const float gate=follow(&s.gate,s.stale<s.timeout?1.f:0.f,fadeRate);
      const float outL=soft((farL-follow(&s.highpassL,farL,cutoff(16)))*gate);
      const float outR=soft((farR-follow(&s.highpassR,farR,cutoff(16)))*gate);
      s.blend=min(1,s.blend+dt*185);
      busL[i]=s.prevL=lerp(s.prevL,outL,s.blend);
      busR[i]=s.prevR=lerp(s.prevR,outR,s.blend);
    }
  }
}
