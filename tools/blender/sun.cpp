#include "rays.hpp"

// Cosine-weighted skylight at the road. Interleave the azimuth between
// neighbours so long walls never form stripes. The distance weight keeps
// contact shadows at the barriers distinct from the soft distant skylight.
namespace {
constexpr int samples=48;
constexpr float limit=44.f;
struct Hemisphere {
    V directions[samples];
    Hemisphere(){
        for(int j=0;j<samples;++j){
            const float r2=(j+.5f)/samples,angle=j*2.39996323f,r=std::sqrt(r2);
            directions[j]={r*std::cos(angle),r*std::sin(angle),std::sqrt(1.f-r2)};
        }
    }
};
float skyCover(RTCScene scene,V at,const Cutout* uv,const Image* images,float gx,float gy,
               const Hemisphere& dome,int x,int y){
    float cover=0;
    const float theta=std::fmod(.754877666*x+.569840296*y,1.)*6.283185307;
    const float ca=std::cos(theta),sa=std::sin(theta);
    // Orthonormal basis on banked/elevated sections.
    const float inv=1.f/std::sqrt(gx*gx+gy*gy+1.f);
    const V n={-gx*inv,-gy*inv,inv};
    const float a=1.f/(1.f+n.z),b=-a*n.x*n.y;
    const V u={1.f-a*n.x*n.x,b,-n.x};
    const V v={b,1.f-a*n.y*n.y,-n.y};
    for(const auto p:dome.directions){
        const float i=p.x*ca-p.y*sa,j=p.x*sa+p.y*ca;
        const V d={i*u.x+j*v.x+p.z*n.x,i*u.y+j*v.y+p.z*n.y,i*u.z+j*v.z+p.z*n.z};
        const float dist=blockerDistance(scene,at,d,uv,images,limit);
        const float hit=1.f-dist/limit;
        cover+=hit*hit*(3.f-2.f*hit);
    }
    return cover/samples;
}
}

extern "C" int sunlight(const V* points,int n,const int* soil,int ns,const int* occluders,int no,
                        const Cutout* uv,const Image* images,const V* light,float x0,float y0,
                        float pitch,int width,int height,float* output){
    auto device=rtcNewDevice("threads=2");
    if(!device)return 1;
    auto land=makeScene(device,points,n,soil,ns);
    auto shade=makeScene(device,points,n,occluders,no);
    const V sun=*light;
    const Hemisphere dome;
    #pragma omp parallel for schedule(dynamic,8) num_threads(2)
    for(int y=0;y<height;y++){
        for(int x=0;x<width;x++){
            // Sample the local road, runoff or grass elevation under the
            // bridge or overhanging canopy, never the canopy roof itself.
            const float a=x0+(x+.5f)*pitch,b=y0+(y+.5f)*pitch;
            const auto ground=trace(land,{a,b,4096.f},{0,0,-1},0,8192.f);
            if(ground.hit.geomID==RTC_INVALID_GEOMETRY_ID)continue;
            const float z=4096.f-ground.ray.tfar+.065f;
            const auto normal=ground.hit;
            const float nz=normal.Ng_z;
            const float k=std::abs(nz)<1.e-7f?0.f:-1.f/nz;
            const float gx=std::clamp(normal.Ng_x*k,-.5f,.5f),gy=std::clamp(normal.Ng_y*k,-.5f,.5f);
            int covered=0;
            for(int j=0;j<4;j++){
                const float dx=(j%2?.25f:-.25f)*pitch,dy=(j/2?.25f:-.25f)*pitch;
                if(blocked(shade,{a+dx,b+dy,z+gx*dx+gy*dy},sun,uv,images))++covered;
            }
            output[y*width+x]=covered*.25f;
            output[(y+height)*width+x]=skyCover(shade,{a,b,z},uv,images,gx,gy,dome,x,y);
        }
    }
    int err=rtcGetDeviceError(device);
    rtcReleaseScene(land);rtcReleaseScene(shade);rtcReleaseDevice(device);
    return err;
}
