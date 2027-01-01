// Deterministic WebAssembly scan conversion for the optional 2D canvas.
typedef unsigned u32;
typedef unsigned char u8;
typedef float f32;
#define API(name) __attribute__((export_name(#name)))
#define INLINE static inline __attribute__((always_inline))
extern u8 __heap_base;
API(start) u32 start(void){ return ((u32)&__heap_base+15)&~15u; }

// JS owns the arena. Each call uses offsets into the same linear memory.
// No allocator, DOM, GL, SIMD or native libraries are needed at run time.
typedef struct { f32 x,y,z; } V;
typedef struct { f32 u,v; } UV;
typedef struct { u32 width,height,pixels,wrap; } Level;
typedef struct { u32 levels,srgb; Level mip[14]; } Image;
enum { WRAP_U=1,WRAP_V=2,FLIP_V=4,ALPHA_GREEN=8 };
INLINE f32 absf(f32 x){return __builtin_fabsf(x);}
INLINE f32 minf(f32 a,f32 b){return a<b?a:b;}
INLINE f32 maxf(f32 a,f32 b){return a>b?a:b;}
INLINE f32 sat(f32 x){return minf(maxf(x,0),1);}
INLINE f32 square(f32 x){return x*x;}
INLINE f32 cube(f32 x){return x*x*x;}
INLINE f32 smooth(f32 a,f32 b,f32 x){x=sat((x-a)/(b-a));return x*x*(3-2*x);}
INLINE f32 root(f32 x){return __builtin_sqrtf(x);}
INLINE V scale(V a,f32 t){return (V){a.x*t,a.y*t,a.z*t};}
INLINE V add(V a,V b){return (V){a.x+b.x,a.y+b.y,a.z+b.z};}
INLINE V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
INLINE V mul(V a,V b){return (V){a.x*b.x,a.y*b.y,a.z*b.z};}
INLINE V mix(V a,V b,f32 t){return add(a,scale(sub(b,a),t));}
INLINE f32 dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
INLINE V unit(V a){return scale(a,1.f/root(1e-18f+dot(a,a)));}
INLINE V vector(const f32 *m,V p){
    return (V){m[0]*p.x+m[4]*p.y+m[8]*p.z,m[1]*p.x+m[5]*p.y+m[9]*p.z,m[2]*p.x+m[6]*p.y+m[10]*p.z};
}
INLINE V point(const f32 *m,V p){return add(vector(m,p),(V){m[12],m[13],m[14]});}
INLINE f32 frac(f32 x){return x-__builtin_floorf(x);}
INLINE V rgb(u32 x){return (V){(x&255)*(1.f/255),((x>>8)&255)*(1.f/255),((x>>16)&255)*(1.f/255)};}
INLINE u32 encode(V v){
    return (u32)(255.f*sat(v.x)+.5f)|((u32)(255.f*sat(v.y)+.5f)<<8)|((u32)(255.f*sat(v.z)+.5f)<<16)|0xff000000;
}
INLINE u32 mean(u32 a,u32 b){return (a&b)+(((a^b)&0xfefefefe)>>1);}
API(imageBytes) u32 imageBytes(u32 w,u32 h){
    u32 bytes=sizeof(Image);
    for(int i=0;i<14 && w && h;i++,w>>=1,h>>=1)bytes+=4*w*h;
    return bytes;
}
API(imageData) u32 *imageData(Image *image){return (u32 *)(image+1);}
API(updateImage) void updateImage(Image *image,u32 w,u32 h,u32 wrap,u32 srgb,u32 levels){
    u32 *dst=imageData(image);
    image->srgb=srgb;
    image->mip[0]=(Level){w,h,(u32)dst,wrap};
    image->levels=1;
    while(w>1&&h>1&&image->levels<levels&&image->levels<14){
        u32 *src=dst;
        dst+=w*h;
        for(u32 y=0;y<h/2;y++){
            u32 *a=src+y*w*2,*b=a+w,*o=dst+y*(w/2);
            for(u32 x=0;x<w/2;x++)
                o[x]=mean(mean(a[2*x],a[2*x+1]),mean(b[2*x],b[2*x+1]));
        }
        w>>=1;h>>=1;
        image->mip[image->levels++]=(Level){w,h,(u32)dst,wrap};
    }
}
INLINE const Level *mip(const Image *m,f32 footprint){
    if(!m)return 0;
    // Choose the nearest power of two without a logarithm.
    union {f32 v;u32 bits;} n={maxf(1,footprint*m->mip[0].width*1.30f)};
    u32 level=(n.bits>>23)-127;
    return m->mip+(level<m->levels?level:m->levels-1);
}
INLINE u32 tex(const Level *m,f32 u,f32 v){
    if(m->wrap&FLIP_V)v=1-v;
    u=(m->wrap&WRAP_U)?frac(u):sat(u);
    v=(m->wrap&WRAP_V)?frac(v):sat(v);
    u32 x=(u32)(u*m->width),y=(u32)(v*m->height);
    u32 c=((u32 *)m->pixels)[(x<m->width?x:m->width-1)+(y<m->height?y:m->height-1)*m->width];
    return (m->wrap&ALPHA_GREEN)?(c<<16)|0xffffff:c;
}

typedef struct {
    V eye,sun,direct,ambient,haze;
    f32 fog,near,far,fx,fy;
    V right,up,back;
    f32 skyU,skyV,skyGain;
} Light;
static const Light *light;
static const Image *sky;
static f32 *depth;
static u32 *pixels;
static int width,height;
static f32 cx,cy,skyFill,toeSlope;
// atan2 and latitude on an equirectangular sky, only for visible rays.
// Polynomial approximation keeps the module import-free.
INLINE f32 azimuth(f32 x,f32 z){
    f32 ax=absf(x),az=absf(z),r=minf(ax,az)/maxf(1e-10f,maxf(ax,az));
    f32 a=r*(.159027f+r*r*(-.05168f+r*r*(.0248f-.0073f*r*r)));
    if(az>ax)a=.25f-a;
    if(x<0)a=.5f-a;
    return .5f+(z<0?-a:a);
}
INLINE V panorama(V d,const Level *m){
    if(!m)return light->haze;
    f32 y=absf(d.y),h=.5f-root(maxf(0,1-y))*(.49998f+y*(-.067499f+y*(.02362f-.00596f*y)));
    f32 u=azimuth(d.x,d.z)+light->skyU;
    f32 v=.5f+(d.y<0?-h:h)+light->skyV*smooth(0,.49f,d.y);
    V c=rgb(tex(m,u,v));
    return mix(light->haze,scale(mul(c,c),light->skyGain),smooth(-.08f,.25f,d.y));
}
INLINE f32 tone(f32 x){
    x=maxf(0,x);
    // The worker uses vertex lighting without the full radiance probe.
    // Lift the shadow range on the same curve for sky, body and road.
    // Keep zero black, leave white at unity and avoid a per-pixel pow().
    f32 y=root(x*(1.36f*x+.147f)/(x*(1.38f*x+.55f)+.163f));
    // Preserve shadow separation under floodlights, where skylight is low.
    return root(y*(.78f+.22f*y))*sat(.30f+y*toeSlope);
}
INLINE V display(V c){
    V v={tone(c.x),tone(c.y),tone(c.z)};
    // Approximate the cool skylight in the midtones without tinting
    // the black and white points or the night lighting.
    v.y+=.5f*skyFill*v.y*(1.f-v.y);
    v.z+=skyFill*v.z*(1.f-v.z);
    return v;
}
API(begin) void begin(int w,int h,f32 *z,u32 *out,const Light *view,const Image *skyMap){
    width=w;height=h;cx=w*.5f;cy=h*.5f;
    depth=z;pixels=out;light=view;sky=skyMap;
    skyFill=.12f*sat((view->skyGain-.12f)*1.25f);
    toeSlope=view->skyGain<.12f?10.f:19.f;
    for(int i=0;i<w*h;i++)z[i]=0;
}
API(background) void background(void){
    const Level *env=mip(sky,1.f/width*.25f);
    for(int y=0;y<height;y++){
        V base=sub(scale(light->up,(cy-y-.5f)/(cy*light->fy)),light->back);
        V step=scale(light->right,1.f/(cx*light->fx));
        for(int x=0;x<width;x++){
            int i=y*width+x;
            if(depth[i]!=0)continue;
            V d=unit(add(base,scale(step,x+.5f-cx)));
            pixels[i]=encode(display(panorama(d,env)));
        }
    }
}

typedef struct { V position,normal,color; UV uv,uv2; V paint; } Vertex;
typedef struct { V lit,specular; UV uv; f32 opacity; } Shade;
typedef struct {
    f32 proj[16],model[16],normal[16];
    V base,emission;
    f32 rough,metal,occ,alpha,opacity,bias;
    V stripe,pin;
    f32 layout,car;
    f32 uScale,vScale,uBase,vBase;
} Material;
enum {
    BASIC=1, MASK=2, FLAT=4, FRONT=8, BACK=16, GLASS=32, BODY=64,
    NOCOLOR=128, NO_DEPTH=256, FOG=512, ROAD=1024, GRASS=2048
};
enum {L=1,R=2,T=4,B=8,N=16,F=32};
typedef struct {
    u32 serial,code,ready;
    V clip;
    f32 x,y,q;
    Shade color;
} Projected;
static int countDrawn;
static u32 serial,flags;
static const Material *mat;
static const Image *albedo,*rubber;
static const Vertex *mesh;
static Projected *cache;

API(bytes) int bytes(int points){return sizeof(Projected)*points;}
API(materialBytes) int materialBytes(void){return sizeof(Material);}
API(vertexBytes) int vertexBytes(void){return sizeof(Vertex);}
API(lightBytes) int lightBytes(void){return sizeof(Light);}
INLINE void project(Projected *p,V v){
    p->clip=v;
    p->q=1.f/maxf(v.z,.000001f);
    p->x=cx*(1+v.x*p->q);
    p->y=cy*(1-v.y*p->q);
}
INLINE Projected *vertex(u32 i){
    Projected *p=cache+i;
    if(p->serial==serial)return p;
    p->serial=serial;
    p->ready=0;
    V v=point(mat->proj,mesh[i].position);
    p->code=(v.x< -v.z?L:0)|(v.x>v.z?R:0)|(v.y>v.z?T:0)|(v.y< -v.z?B:0)
       |(v.z<light->near?N:0)|(v.z>light->far?F:0);
    project(p,v);
    return p;
}
INLINE UV mixUV(UV a,UV b,f32 t){return (UV){a.u+(b.u-a.u)*t,a.v+(b.v-a.v)*t};}
INLINE V paint(V c,V p){
    const int formula=mat->car>.5f;
    f32 x=absf(p.x),edge;
    if(mat->layout<1.5f){
        f32 band=formula?.112f-.064f*smooth(.7f,2.3f,p.z):.211f;
        edge=absf(x-(band*.5f+.019f))-band*.5f;
    }else{
        f32 z=frac(p.z*.3501408748f+.5f)*2.f-1.f;
        f32 wave=z*(1.f-absf(z))*4.f;
        f32 boundary=(formula?.46f:.68f)+.122f*p.z+.07f*wave*(.775f+.225f*absf(wave));
        edge=minf(boundary-p.y,.2f+x)+(formula?.43f:.35f)*(1-x);
    }
    return mix(mix(c,mat->stripe,1-smooth(-.007f,.007f,edge)),mat->pin,1-smooth(.002f,.008f,absf(edge+.009f)));
}
// Light is evaluated once per referenced vertex, before perspective-correct
// interpolation. Both cameras use the same normals and sun as the GPU.
static Shade illuminate(const Vertex *in){
    V base=mat->base;
    if(mat->layout>.5f)base=paint(base,in->paint);
    V c=mul(base,in->color),spec=mat->emission;
    f32 opacity=mat->opacity;
    if(!(flags&BASIC)){
        V p=point(mat->model,in->position);
        V n=(flags&FLAT)?(V){0,1,0}:unit(vector(mat->normal,in->normal));
        f32 diffuse=sat(dot(n,light->sun));
        f32 a=sat(.5f+.5f*n.y);
        // Indirect bounce from the asphalt and painted floor.
        V fill=mix((V){.091f,.123f,.169f},light->ambient,a);
        V lit=add(fill,scale(light->direct,diffuse));
        if(mat->rough<.72f || (flags&GLASS)){
            V view=unit(sub(light->eye,p));
            f32 cosine=dot(view,n);
            if(cosine<0){n=scale(n,-1);cosine=-cosine;}
            f32 graze=cube(1-sat(cosine));
            V r=sub(scale(n,cosine*2),view);
            V reflection=mix((V){.032f,.038f,.045f},light->haze,smooth(-.2f,.20f,r.y));
            if(flags&(BODY|GLASS)){
                const Level *m=mip(sky,(.001f+mat->rough*.011f));
                reflection=mix(reflection,panorama(r,m),smooth(-.05f,.22f,r.y));
            }
            f32 sun=sat(dot(r,light->sun));
            f32 rough=maxf(.085f,mat->rough);
            f32 highlight=square(1.f/(1.f+(1.f-sun)*5.f/(rough*rough)));
            f32 strength=.12f/(rough*rough);
            V neutral={1,1,1};
            V gloss=mix(scale(neutral,.024f),c,mat->metal);
            gloss=mix(gloss,neutral,(flags&(GLASS|BODY)?.43f:.15f)*graze);
            V reflected=mul(gloss,add(scale(reflection,square(1.f-.84f*rough)),
                                     scale(light->direct,strength*highlight)));
            if(flags&GLASS){
                opacity*=1-.66f*smooth(1.3f,1.48f,in->paint.z);
                opacity=sat(opacity+.65f*graze);
                reflected=scale(reflected,1.82f);
            }
            if(flags&BODY){
                reflected=add(reflected,scale(reflection,.021f+.18f*graze));
                reflected=add(reflected,scale(light->direct,.67f*highlight));
            }
            spec=add(spec,reflected);
            lit=scale(lit,1.f-.47f*mat->metal);
        }
        c=mul(c,lit);
    }
    UV uv={in->uv.u*mat->uScale+mat->uBase,in->uv.v*mat->vScale+mat->vBase};
    if(rubber){
        u32 shade=tex(&rubber->mip[0],in->uv2.u,in->uv2.v)&255;
        c=scale(c,1-mat->occ*(1-shade/255.f));
    }
    return (Shade){c,spec,uv,opacity};
}
INLINE void shade(Projected *p){
    if(p->ready)return;
    p->ready=1;
    p->color=illuminate(mesh+(p-cache));
}
// A triangle cut by the eye plane is clipped in homogeneous space before
// the perspective divide. This matters for the halo, window frame and road.
INLINE Projected cut(Projected *a,Projected *b){
    f32 k=(light->near-a->clip.z)/(b->clip.z-a->clip.z);
    Projected out={0};
    out.ready=1;
    V p=mix(a->clip,b->clip,k);
    p.z=light->near;
    project(&out,p);
    out.color=(Shade){mix(a->color.lit,b->color.lit,k),
        mix(a->color.specular,b->color.specular,k),mixUV(a->color.uv,b->color.uv,k),
        a->color.opacity+(b->color.opacity-a->color.opacity)*k};
    return out;
}

static int shadowSize;
static const f32 *settings;
static const Image *footprint;
static f32 *shadows;
API(shadowMap) void shadowMap(int size,f32 *depthBuffer,const f32 *parameters,const Image *field){
    shadowSize=size;settings=parameters;footprint=field;shadows=depthBuffer;
    for(int i=0;i<size*size;i++)shadows[i]=1;
}
// Transform the existing simplified shadow casters into the sun's
// orthographic view. The z buffer is normalised light space distance.
API(cast) void cast(const Vertex *points,const u32 *ix,u32 length,const f32 *modelToSun){
    for(u32 i=0;i+2<length;i+=3){
        V a=point(modelToSun,points[ix?ix[i]:i].position);
        V b=point(modelToSun,points[ix?ix[i+1]:i+1].position);
        V c=point(modelToSun,points[ix?ix[i+2]:i+2].position);
        f32 side=(f32)shadowSize;
        int x0=(int)maxf(0,side*minf(a.x,minf(b.x,c.x)));
        int x1=(int)minf(side,1+side*maxf(a.x,maxf(b.x,c.x)));
        int y0=(int)maxf(0,side*minf(a.y,minf(b.y,c.y)));
        int y1=(int)minf(side,1+side*maxf(a.y,maxf(b.y,c.y)));
        if(x0>=x1||y0>=y1)continue;
        b=sub(b,a);c=sub(c,a);
        f32 det=b.x*c.y-b.y*c.x;
        if(absf(det)<1e-12f)continue;
        f32 k=1.f/det;
        for(int y=y0;y<y1;y++){
            f32 dy=(y+.5f)/side-a.y;
            for(int x=x0;x<x1;x++){
                f32 dx=(x+.5f)/side-a.x;
                f32 beta=(dx*c.y-dy*c.x)*k,gamma=(dy*b.x-dx*b.y)*k;
                if(beta<0||gamma<0||beta+gamma>1)continue;
                f32 z=a.z+beta*b.z+gamma*c.z;
                int at=y*shadowSize+x;
                shadows[at]=minf(shadows[at],z);
            }
        }
    }
}
INLINE f32 contact(int x,int y,f32 z){
    if(!shadowSize||z>34)return 1;
    V eye={(x+.5f-cx)*z/(cx*light->fx),(cy-.5f-y)*z/(cy*light->fy),-z};
    V sun=point(settings,eye);
    f32 shade=1,scaleUV=shadowSize;
    f32 a=sun.x*scaleUV-.5f,b=sun.y*scaleUV-.5f;
    if(a>=0 && b>=0 && a<scaleUV-1 && b<scaleUV-1){
        int u=(int)a,v=(int)b;
        f32 f=a-u,g=b-v;
        const f32 *p=shadows+u+v*shadowSize;
        f32 d=sun.z-.00014f;
        f32 s0=(1.f-f)*(d>p[0])+f*(d>p[1]);
        f32 s1=(1.f-f)*(d>p[shadowSize])+f*(d>p[shadowSize+1]);
        shade-=.67f*((1-g)*s0+g*s1);
    }
    if(footprint&&(flags&ROAD)){
        V q=point(settings+16,eye);
        if(absf(q.x)<2&&absf(q.z)<4&&absf(q.y)<.45f){
            const Level *l=footprint->mip;
            f32 body=(tex(l,.5f+q.x*.25f,.5f+q.z*.125f)&255)/255.f;
            f32 left=q.x<0?-settings[32]:settings[32];
            f32 ax=q.x-left,az=q.z+settings[33],cosine=settings[34],sine=settings[35];
            f32 tx=cosine*ax-sine*az+left,tz=sine*ax+cosine*az-settings[33];
            f32 tyre=absf(az)<1.75f?((tex(l,.5f+tx*.25f,.5f+tz*.125f)>>8)&255)/255.f:0;
            f32 cover=(1-(1-body)*(1-tyre))*(1-smooth(.13f,.45f,absf(q.y)));
            shade*=1-.9f*cover;
        }
    }
    return shade;
}
INLINE void exchange(Projected **x,Projected **y){
    Projected *p=*x;*x=*y;*y=p;
}
INLINE int startAt(f32 edge,int end){
    return (int)minf(maxf(0.f,__builtin_ceilf(edge-.5f)),(f32)end);
}
// Scan matching pairs of edges with a half-open top/left fill rule. Use
// reciprocal camera depth both for the z buffer and the UV interpolation.
static void triangle(Projected *a,Projected *b,Projected *c){
    f32 determinant=(b->x-a->x)*(c->y-a->y)-(c->x-a->x)*(b->y-a->y);
    if(absf(determinant)<1.e-7f)return;
    if(((flags&FRONT)&&determinant>0)||((flags&BACK)&&determinant<0))return;
    if(a->y>b->y)exchange(&a,&b);
    if(b->y>c->y)exchange(&b,&c);
    if(a->y>b->y)exchange(&a,&b);
    int y0=startAt(a->y,height),y2=startAt(c->y,height);
    if(y0>=y2)return;
    int xmin=startAt(minf(a->x,minf(b->x,c->x)),width);
    int xmax=startAt(maxf(a->x,maxf(b->x,c->x)),width);
    if(xmin>=xmax)return;
    f32 dx1=b->x-a->x,dx2=c->x-a->x,dy1=b->y-a->y,dy2=c->y-a->y;
    f32 inv=1.f/(dx1*dy2-dy1*dx2);
    f32 bs=dy2*inv,cs=-dy1*inv;
    f32 longSlope=dx2/dy2;
    f32 shortSlope=dy1>0?dx1/dy1:0;
    f32 lastSlope=c->y>b->y?(c->x-b->x)/(c->y-b->y):0;
    int prepared=0;
    const Level *image=0;
    for(int y=y0;y<y2;y++){
        f32 py=y+.5f,ry=py-a->y;
        f32 first=a->x+ry*longSlope;
        f32 second=(py<b->y)?a->x+ry*shortSlope:b->x+(py-b->y)*lastSlope;
        int start=startAt(minf(first,second),width),end=startAt(maxf(first,second),width);
        if(start>=end)continue;
        int i=y*width+start;
        f32 dx=start+.5f-a->x;
        f32 wb=(dx*dy2-ry*dx2)*inv,wc=(ry*dx1-dx*dy1)*inv;
        for(int x=start;x<end;x++,i++,wb+=bs,wc+=cs){
            f32 bq=wb*b->q,cq=wc*c->q,aq=(1.f-wb-wc)*a->q;
            f32 q=aq+bq+cq;
            if(q<1.f/light->far||q*(1.f+mat->bias)<=depth[i])continue;
            if(!prepared){
                shade(a);shade(b);shade(c);
                prepared=1;
                if(albedo){
                    UV ta=a->color.uv,tb=b->color.uv,tc=c->color.uv;
                    f32 u1=tb.u-ta.u,u2=tc.u-ta.u,v1=tb.v-ta.v,v2=tc.v-ta.v;
                    f32 f=maxf(absf(u1*dy2-u2*dy1),absf(v1*dy2-v2*dy1));
                    f=maxf(f,maxf(absf(dx1*u2-dx2*u1),absf(dx1*v2-dx2*v1)));
                    image=mip(albedo,f*absf(inv)*((flags&ROAD)?.33f:.78f));
                }
            }
            f32 z=1.f/q,wa=aq*z,w2=bq*z,w3=cq*z;
            f32 opacity=wa*a->color.opacity+w2*b->color.opacity+w3*c->color.opacity;
            u32 sample=0xffffffff;
            if(image){
                f32 u=wa*a->color.uv.u+w2*b->color.uv.u+w3*c->color.uv.u;
                f32 v=wa*a->color.uv.v+w2*b->color.uv.v+w3*c->color.uv.v;
                sample=tex(image,u,v);
                if((flags&MASK)||(sample>>24)<255){
                    f32 alpha=(sample>>24)*(1.f/255.f);
                    if(alpha<mat->alpha||alpha<.004f)continue;
                    if((flags&NO_DEPTH)||!mat->alpha)opacity*=alpha;
                }
            }
            if(!(flags&NO_DEPTH))depth[i]=q*(1.f+mat->bias);
            if(flags&NOCOLOR)continue;
            V diffuse=add(add(scale(a->color.lit,wa),scale(b->color.lit,w2)),scale(c->color.lit,w3));
            if(image){
                V t=rgb(sample);
                if(albedo->srgb)t=mul(t,t);
                diffuse=mul(diffuse,t);
            }
            V spec=add(add(scale(a->color.specular,wa),scale(b->color.specular,w2)),scale(c->color.specular,w3));
            V color=add(diffuse,spec);
            if(!(flags&BASIC))color=scale(color,contact(x,y,z));
            if(flags&FOG){
                f32 f=z*light->fog;
                color=mix(color,light->haze,1.f-1.f/(1.f+f*f*(1.f+.6f*f*f)));
            }
            V displayColor=display(color);
            if(opacity<.999f)displayColor=mix(rgb(pixels[i]),displayColor,sat(opacity));
            pixels[i]=encode(displayColor);
        }
    }
}
static void nearClip(Projected *a,Projected *b,Projected *c){
    // Each of the three edges contributes at most one intersection.
    Projected edge[2];
    int inside=0,n=0;
    Projected *v[4],*src[4]={a,b,c,a};
    shade(a);shade(b);shade(c);
    for(int j=0;j<3;j++){
        Projected *left=src[j],*right=src[j+1];
        if(!(left->code&N))v[inside++]=left;
        if((left->code^right->code)&N){
            edge[n]=cut(left,right);
            v[inside++]=&edge[n++];
        }
    }
    if(inside>=3)triangle(v[0],v[1],v[2]);
    if(inside==4)triangle(v[0],v[2],v[3]);
}
API(bind) void bind(Projected *workspace,const Material *value,const Vertex *vertices,
                   const Image *map,const Image *ao,u32 options,u32 stamp){
    cache=workspace;mat=value;mesh=vertices;
    albedo=map;rubber=ao;flags=options;serial=stamp;
    countDrawn=0;
}

// Consecutive meshopt triangles tend to be neighbours. Test their box
// before fetching or projecting vertices. Bounds are local to the part,
// so they move with a steering hand, wheel or the complete car.
enum { GROUP_INDICES=64*3 };
typedef struct { V center,half; } Bounds;
API(boundBytes) u32 boundBytes(u32 count){
    return count<2*GROUP_INDICES?0:sizeof(Bounds)*((count+GROUP_INDICES-1)/GROUP_INDICES);
}
API(bounds) void bounds(Bounds *out,const Vertex *points,const u32 *ix,u32 count){
    for(u32 j=0;j<count;j+=GROUP_INDICES){
        u32 end=j+GROUP_INDICES<count?j+GROUP_INDICES:count;
        V lo=points[ix?ix[j]:j].position,hi=lo;
        for(u32 k=j+1;k<end;k++){
            V p=points[ix?ix[k]:k].position;
            lo=(V){minf(lo.x,p.x),minf(lo.y,p.y),minf(lo.z,p.z)};
            hi=(V){maxf(hi.x,p.x),maxf(hi.y,p.y),maxf(hi.z,p.z)};
        }
        *out++=(Bounds){scale(add(lo,hi),.5f),scale(sub(hi,lo),.5f)};
    }
}
INLINE f32 radius(const f32 *m,V half){
    return absf(m[0])*half.x+absf(m[4])*half.y+absf(m[8])*half.z+.001f;
}
static int visible(const Bounds *group){
    const f32 *m=mat->proj;
    V p=point(m,group->center),half=group->half;
    f32 dz=radius(m+2,half),far=p.z+dz,near=p.z-dz;
    if(far<light->near||near>light->far)return 0;
    f32 dx=radius(m,half),dy=radius(m+1,half);
    if(absf(p.x)>far+dx||absf(p.y)>far+dy)return 0;
    if(near<=light->near)return 1;
    f32 q=1.f/near,t=1.f/far;
    f32 l=p.x-dx,r=p.x+dx,b=p.y-dy,u=p.y+dy;
    int x0=startAt(cx*(1+l*(l<0?q:t)),width);
    int x1=startAt(cx*(1+r*(r>0?q:t)),width);
    int y0=startAt(cy*(1-u*(u>0?q:t)),height);
    int y1=startAt(cy*(1-b*(b<0?q:t)),height);
    if(x0>=x1||y0>=y1)return 0;
    // Depth only increases during a pass. A single uncovered pixel or a
    // large box makes this an ordinary draw. Include decal depth bias.
    if((x1-x0)*(y1-y0)>1400)return 1;
    f32 bound=q*(1.00001f+maxf(0,mat->bias));
    for(int y=y0;y<y1;y++){
        const f32 *row=depth+y*width;
        for(int x=x0;x<x1;x++)if(row[x]<=bound)return 1;
    }
    return 0;
}
API(draw) int draw(const u32 *ix,u32 first,u32 length,const Bounds *boxes){
    u32 end=first+length;
    for(u32 i=first;i+2<end;){
        u32 stop=boxes?(i/GROUP_INDICES+1)*GROUP_INDICES:end;
        if(stop>end)stop=end;
        if(boxes&&!visible(boxes+i/GROUP_INDICES)){i=stop;continue;}
        for(;i+2<stop;i+=3){
            Projected *a=vertex(ix?ix[i]:i),*b=vertex(ix?ix[i+1]:i+1),*c=vertex(ix?ix[i+2]:i+2);
            if(a->code&b->code&c->code)continue;
            if((a->code|b->code|c->code)&N)nearClip(a,b,c);else triangle(a,b,c);
            countDrawn++;
        }
        i=stop;
    }
    return countDrawn;
}
