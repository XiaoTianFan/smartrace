#include "rays.hpp"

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
