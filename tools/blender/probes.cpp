// Trace local radiance in the same Blender frame used by the sunlight bake.
// Store the result premultiplied. An open ray has no weight, leaving the sky
// reflection to the Three.js PMREM. Directions are uniform in azimuth and z.
#include "rays.hpp"

namespace {
struct Sample {float r,g,b,weight;};
struct Face {float r,g,b,emission;};
Sample incoming(RTCScene stage,const Cutout* cuts,const Image* textures,
                const Face* tint,V source,V direction,const V* light){
    float near=.012f;
    for(int i=0;i<24;i++){
        auto hit=trace(stage,source,direction,near,210.f);
        if(hit.hit.geomID==RTC_INVALID_GEOMETRY_ID)break;
        const int id=hit.hit.primID;
        const Cutout& c=cuts[id];
        if(c.kind){
            const float a=hit.hit.u,b=hit.hit.v,d=1.f-a-b;
            if(!textures[int(c.kind)-1].blocks(c.u0*d+c.u1*a+c.u2*b,c.v0*d+c.v1*a+c.v2*b)){
                near=hit.ray.tfar+.001f;
                continue;
            }
        }
        const auto& f=tint[id];
        const auto& sun=light[0];
        const auto& power=light[1];
        const auto& sky=light[2];
        V normal={hit.hit.Ng_x,hit.hit.Ng_y,hit.hit.Ng_z};
        const float length=std::sqrt(normal.x*normal.x+normal.y*normal.y+normal.z*normal.z);
        if(!(length>0.f))break;
        const float sign=normal.x*direction.x+normal.y*direction.y+normal.z*direction.z>0?-1.f:1.f;
        const float inv=sign/length;
        const float t=hit.ray.tfar;
        const V point={source.x+direction.x*t+normal.x*inv*.013f,
                       source.y+direction.y*t+normal.y*inv*.013f,
                       source.z+direction.z*t+normal.z*inv*.013f};
        float direct=(sun.x*normal.x+sun.y*normal.y+sun.z*normal.z)*inv;
        if(direct<.001f||blocked(stage,point,sun,cuts,textures))direct=0.f;
        const float fill=.73f+.27f*normal.z*inv;
        const float w=std::clamp((210.f-t)/120.f,0.f,1.f);
        return {f.r*(f.emission+direct*power.x+fill*sky.x)*w,
                f.g*(f.emission+direct*power.y+fill*sky.y)*w,
                f.b*(f.emission+direct*power.z+fill*sky.z)*w,w};
    }
    return {0,0,0,0};
}
}
extern "C" int radiance(const V* xyz,int n,const int* faces,int count,
  const Cutout* cuts,const Image* images,const Face* tint,const V* light,
  const V* origins,int stations,const V* directions,int pixels,int rays,Sample* result){
    auto device=rtcNewDevice("threads=2");
    if(!device)return 1;
    auto stage=makeScene(device,xyz,n,faces,count);
    const float scale=1.f/rays;
    #pragma omp parallel for schedule(dynamic,3) num_threads(2)
    for(int i=0;i<stations;i++){
        for(int j=0;j<pixels;j++){
            Sample total={0,0,0,0};
            for(int k=0;k<rays;k++){
                auto s=incoming(stage,cuts,images,tint,origins[i],directions[j*rays+k],light);
                total.r+=s.r;total.g+=s.g;total.b+=s.b;total.weight+=s.weight;
            }
            result[i*pixels+j]={total.r*scale,total.g*scale,total.b*scale,total.weight*scale};
        }
    }
    rtcReleaseScene(stage);
    auto status=rtcGetDeviceError(device);
    rtcReleaseDevice(device);
    return int(status);
}
