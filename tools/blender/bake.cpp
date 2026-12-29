// Static contact lighting for Blender exports. No ray tracing is needed at runtime.
// Distances, ray bias and falloff are in metres. Mesh vertices are in Blender space.
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>
#include <vector>
namespace {
struct V {
    float x,y,z;
    V operator+(V b)const { return {x+b.x,y+b.y,z+b.z}; }
    V operator*(float f)const { return {x*f,y*f,z*f}; }
    V cross(V b)const { return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x}; }
    V unit()const {
        const float s=x*x+y*y+z*z;
        return s<1e-10f ? V{0,0,1} : (*this)*(1.f/std::sqrt(s));
    }
};
float visibility(RTCScene scene, V p,V n,float bias,float limit, const std::vector<V>& pattern) {
    const auto u=(std::abs(n.z)<.9f ? V{0,0,1} : V{1,0,0}).cross(n).unit();
    const auto v=n.cross(u);
    const auto o=p+n*bias;
    float shadow=0;
    for(const auto q:pattern){
        const V d=u*q.x+v*q.y+n*q.z;
        RTCRayHit h{};
        h.ray.org_x=o.x;h.ray.org_y=o.y;h.ray.org_z=o.z;
        h.ray.dir_x=d.x;h.ray.dir_y=d.y;h.ray.dir_z=d.z;
        h.ray.tnear=bias*.25f;h.ray.tfar=limit;h.ray.mask=~0u;
        h.hit.geomID=RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene,&h);
        if(h.hit.geomID!=RTC_INVALID_GEOMETRY_ID){
            const float k=h.ray.tfar/limit;
            shadow+=(1.f-k)/(1.f+2.f*k);
        }
    }
    return 1.f-shadow/pattern.size();
}
}
static int sampleHemisphere(const V* points, int count, const int* faces, int triangles,
                    const V* samples, const V* normals, int n, float* result,
                    int rays, float bias, float radius, bool twoSided) {
    RTCDevice device=rtcNewDevice("threads=2");
    if(!device)return 1;
    RTCScene scene=rtcNewScene(device);
    auto g=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
    rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,points,0,12,count);
    rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,faces,0,12,triangles);
    rtcCommitGeometry(g);rtcAttachGeometry(scene,g);rtcReleaseGeometry(g);rtcCommitScene(scene);
    std::vector<V> pattern;
    // A fixed, cosine-weighted disk pattern avoids stochastic noise on small trim.
    for(int j=0;j<rays;j++){
        const float f=(j+.5f)/rays,r=std::sqrt(f),a=j*2.39996323f;
        pattern.push_back({r*std::cos(a),r*std::sin(a),std::sqrt(1.f-f)});
    }
    #pragma omp parallel for schedule(dynamic,128) num_threads(3)
    for(int i=0;i<n;i++){
        const auto normal=normals?normals[i].unit():V{0,0,1};
        float a=visibility(scene,samples[i],normal,bias,radius,pattern);
        // Open ribbons and reverse-wound lathed surfaces are two-sided.
        // Select the exposed side instead of darkening a whole tyre or wall.
        if(twoSided&&a<.94f)a=std::max(a,visibility(scene,samples[i],normal*(-1),bias,radius,pattern));
        result[i]=a;
    }
    int err=rtcGetDeviceError(device);
    rtcReleaseScene(scene);rtcReleaseDevice(device);
    return err;
}

extern "C" int bake(const V* points, int count, const int* faces, int triangles,
                    const V* samples, const V* normals, int n, float* result,
                    int rays, float bias, float radius) {
    return sampleHemisphere(points,count,faces,triangles,samples,normals,n,result,rays,bias,radius,true);
}

extern "C" int roadContact(const V* points, int count, const int* faces, int triangles,
                          const V* samples, int n, float* result, int rays, float radius) {
    // Only the upper hemisphere contributes to the road illumination.
    return sampleHemisphere(points,count,faces,triangles,samples,nullptr,n,result,rays,.001f,radius,false);
}
