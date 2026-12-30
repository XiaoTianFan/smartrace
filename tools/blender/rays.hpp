#pragma once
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
float blockerDistance(RTCScene scene,V origin,V sun,const Cutout* coords,const Image* images,float limit) {
    float near=.008f;
    for(int j=0;j<32;j++){
        const auto h=trace(scene,origin,sun,near,limit);
        if(h.hit.geomID==RTC_INVALID_GEOMETRY_ID)return limit;
        const auto& c=coords[h.hit.primID];
        if(!c.kind)return h.ray.tfar;
        const float x=h.hit.u,y=h.hit.v,w=1.f-x-y;
        if(images[int(c.kind)-1].blocks(c.u0*w+c.u1*x+c.u2*y,c.v0*w+c.v1*x+c.v2*y))return h.ray.tfar;
        near=h.ray.tfar+.001f;
        if(near>=limit)return limit;
    }
    return near;
}
bool blocked(RTCScene scene,V origin,V sun,const Cutout* coords,const Image* images) {
    return blockerDistance(scene,origin,sun,coords,images,520.f)<520.f;
}
}
