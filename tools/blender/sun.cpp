// Long-range direct light for the ground. Trace the actual stage, including
// the transparent gaps in foliage, at four samples per texel in Blender space.
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>

namespace {
struct V { float x,y,z; };
struct Cutout { float u0,v0,u1,v1,u2,v2,kind; };
struct Image {
    const float* alpha;
    int width,height;
    bool blocks(float u,float v) const {
        const int x=std::clamp(int(u*width),0,width-1);
        const int y=std::clamp(int(v*height),0,height-1);
        return alpha[y*width+x]>.36f;
    }
};
RTCScene makeScene(RTCDevice device,const V* points,int n,const int* faces,int triangles) {
    auto scene=rtcNewScene(device);
    auto shape=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
    rtcSetSharedGeometryBuffer(shape,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,points,0,12,n);
    rtcSetSharedGeometryBuffer(shape,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,faces,0,12,triangles);
    rtcCommitGeometry(shape);
    rtcAttachGeometry(scene,shape);
    rtcReleaseGeometry(shape);
    rtcCommitScene(scene);
    return scene;
}
RTCRayHit trace(RTCScene scene,V origin,V dir,float near,float far){
    RTCRayHit h{};
    h.ray.org_x=origin.x;h.ray.org_y=origin.y;h.ray.org_z=origin.z;
    h.ray.dir_x=dir.x;h.ray.dir_y=dir.y;h.ray.dir_z=dir.z;
    h.ray.tnear=near;h.ray.tfar=far;h.ray.mask=~0u;
    h.hit.geomID=RTC_INVALID_GEOMETRY_ID;
    rtcIntersect1(scene,&h);
    return h;
}
bool blocked(RTCScene scene,V origin,V sun,const Cutout* coords,const Image* images) {
    float near=.008f;
    for(int j=0;j<32;j++){
        const auto h=trace(scene,origin,sun,near,520.f);
        if(h.hit.geomID==RTC_INVALID_GEOMETRY_ID)return false;
        const auto& c=coords[h.hit.primID];
        if(!c.kind)return true;
        const float x=h.hit.u,y=h.hit.v,w=1.f-x-y;
        if(images[int(c.kind)-1].blocks(c.u0*w+c.u1*x+c.u2*y,c.v0*w+c.v1*x+c.v2*y))return true;
        near=h.ray.tfar+.001f;
    }
    return true;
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
        }
    }
    int err=rtcGetDeviceError(device);
    rtcReleaseScene(land);rtcReleaseScene(shade);rtcReleaseDevice(device);
    return err;
}
