// Offline visibility for the cockpit and exterior views. An Embree ray
// proposes a foreground triangle. A hit alone is never enough to remove
// anything. Certify a continuous opaque sheet over the whole eye box and
// the entire target triangle. A gap, fold, grazing angle, ambiguous edge
// or search budget limit simply leaves the original triangle in place.
#include "rays.hpp"
#include <array>
#include <vector>
#include <unordered_map>
#include <cstdio>
#include <cstdint>
#include <numeric>
#include <cstring>

namespace {
using std::min;
using std::max;
struct D { double x,y,z; };
D wide(V a){return {a.x,a.y,a.z};}
V narrow(D a){return {float(a.x),float(a.y),float(a.z)};}
D operator+(D a,D b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
D operator-(D a,D b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
D operator*(D a,double b){return {a.x*b,a.y*b,a.z*b};}
D magnitude(D a){return {std::abs(a.x),std::abs(a.y),std::abs(a.z)};}
double dot(D a,D b){return a.x*b.x+a.y*b.y+a.z*b.z;}
D cross(D a,D b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
double length(D a){return std::sqrt(dot(a,a));}

struct Eye { D c,r; };
struct Edge {
    int other=-1,order=0;
};
struct Face {
    D v[3],normal;
    Edge edge[3];
};
struct Hash {
    size_t operator()(V a) const{
        std::hash<float> h;
        return h(a.x)^(h(a.y)<<1)^(h(a.z)<<3);
    }
};
struct Equal {bool operator()(V a,V b) const{return a.x==b.x&&a.y==b.y&&a.z==b.z;}};

// Share an edge only when its decoded endpoints match exactly. In
// particular, do not weld across the intentional seam between two panels.
void adjacent(const std::vector<V>& points,std::vector<Face>& faces){
    std::unordered_map<V,uint32_t,Hash,Equal> vertex;
    std::unordered_map<uint64_t,int> edge;
    for(int i=0;i<int(faces.size());i++){
        auto& f=faces[i];
        uint32_t id[3];
        for(int k=0;k<3;k++){
            auto p=points[3*i+k];f.v[k]=wide(p);
            id[k]=vertex.emplace(p,vertex.size()).first->second;
        }
        auto n=cross(f.v[1]-f.v[0],f.v[2]-f.v[0]);
        double len=length(n);
        if(len<1e-11)continue;
        f.normal=n*(1/len);
        for(int k=0;k<3;k++){
            uint32_t a=id[k],b=id[(k+1)%3];
            uint64_t key=(uint64_t(min(a,b))<<32)|max(a,b);
            auto& e=f.edge[k];
            e.order=a<b?1:-1;
            auto [it,inserted]=edge.emplace(key,i*3+k);
            if(inserted||it->second<0)continue;
            int ix=it->second;
            auto& other=faces[ix/3].edge[ix%3];
            if(other.other>=0){
                // More than two incident faces. Reject the whole edge.
                faces[other.other/3].edge[other.other%3].other=-1;
                other.other=-1;it->second=-1;
            }else{
                other.other=3*i+k;e.other=ix;
            }
        }
    }
}

struct Work {
    std::vector<int> seen;
    int serial=0;
    int queue[768];
    explicit Work(size_t n):seen(n){}
};

// Is every possible hit ahead of the film near plane? Use a conservative
// sphere enclosing all near corners for supported lenses, including the
// offset film in fullscreen. Wider projections use the complete buffer.
bool withinNear(const Face& f,Eye e){
    D a=f.v[0]-e.c,b=f.v[1]-e.c,c=f.v[2]-e.c;
    auto distance=[](double a,double b,double c,double r){
        return max(0.,max(min({a,b,c}),-max({a,b,c}))-r);
    };
    D d={distance(a.x,b.x,c.x,e.r.x),distance(a.y,b.y,c.y,e.r.y),distance(a.z,b.z,c.z,e.r.z)};
    return dot(d,d)<.32*.32;
}

int facing(const Face& f,Eye e){
    double d=dot(f.normal,e.c-f.v[0]),r=dot(magnitude(f.normal),e.r);
    return d>r+.003?1:d< -r-.003?-1:0;
}
bool covered(const std::vector<Face>& faces,int first,Eye e,const Face& target,Work& work){
    int count=1;work.queue[0]=first;
    const int serial=++work.serial;
    work.seen[first]=serial;
    for(int at=0;at<count;at++){
        const Face& f=faces[work.queue[at]];
        const int side=facing(f,e);
        if(!side||withinNear(f,e))return false;
        for(D p:target.v)if(side*dot(p-f.v[0],f.normal)>-.003)return false;
        // Edge sign is a scalar triple product, separately affine in
        // eye E and target P. Its extrema are bounded by the vertices of
        // the target and the support function of the axis-aligned eye box.
        unsigned exits=0;
        for(int k=0;k<3;k++){
            D a=f.v[k],dir=f.v[(k+1)%3]-a;
            double lo=1e100,hi=-1e100;
            for(D p:target.v){
                D n=cross(dir,p-a);
                double mid=side*dot(n,e.c-a),r=dot(magnitude(n),e.r);
                lo=min(lo,mid-r);hi=max(hi,mid+r);
            }
            // Always leave room for the float world-to-camera transform.
            double guard=.0015*length(dir)*(1.+length(e.c-a));
            if(hi< -guard){if(at==0)return false;exits=0;break;}
            if(lo<=guard)exits|=1u<<k;
        }
        for(int k=0;k<3;k++)if(exits&(1u<<k)){
            const auto edge=f.edge[k];
            if(edge.other<0)return false;
            int next=edge.other/3;
            const auto& adjacent=faces[next];
            if(edge.order*side!=-adjacent.edge[edge.other%3].order*facing(adjacent,e))return false;
            if(work.seen[next]==serial)continue;
            if(count==int(std::size(work.queue)))return false;
            work.seen[next]=serial;
            work.queue[count++]=next;
        }
    }
    return true;
}

bool hidden(RTCScene scene,const std::vector<Face>& faces,const Face& t,Eye e,Work& work,int i=-1){
    const D center=(t.v[0]+t.v[1]+t.v[2])*(1./3);
    D ray=center-e.c;
    const double d=length(ray);
    if(d<.323)return false;
    // A mathematically occluded face can still reach a sample on a
    // rasterizer with fixed-point subpixel positions. Near a grazing
    // angle even a fraction of a pixel can extrapolate the depth past
    // the blocker. Keep those faces for the whole camera volume.
    // Virtual targets used for the hub proof have no rasterized surface.
    if(i>=0){
        const double minimum=std::abs(dot(t.normal,ray))-dot(magnitude(t.normal),e.r);
        const double farthest=max({length(t.v[0]-e.c),length(t.v[1]-e.c),length(t.v[2]-e.c)})+length(e.r);
        if(minimum<=.025*farthest)return false;
    }
    V origin=narrow(e.c),dir=narrow(ray*(1./d));
    // The first surface may be a thin decal on a solid opaque shell.
    float near=.32f;
    for(int j=0;j<(i<0?36:5);j++){
        auto h=trace(scene,origin,dir,near,float(d-.002));
        if(h.hit.geomID==RTC_INVALID_GEOMETRY_ID||h.hit.primID==unsigned(i))return false;
        if(covered(faces,h.hit.primID,e,t,work))return true;
        near=h.ray.tfar+.001f;
        if(near>=d-.002)return false;
    }
    return false;
}

// For rotating assemblies prove coverage of a *closed volume*, not just
// a few spoke positions. Subdivide ambiguous targets without changing
// their plane. Any gap in the tub causes the candidate radius to shrink.
bool obscured(RTCScene scene,const std::vector<Face>& faces,Eye e,Work& work,D a,D b,D c,int depth){
    Face f{};f.v[0]=a;f.v[1]=b;f.v[2]=c;
    if(hidden(scene,faces,f,e,work))return true;
    if(!depth){
        if(e.r.x<.012)return false;
        D radius=e.r*.5;
        for(int i=0;i<8;i++){
            D shift={i&1?radius.x:-radius.x,i&2?radius.y:-radius.y,i&4?radius.z:-radius.z};
            if(!obscured(scene,faces,{e.c+shift,radius},work,a,b,c,0))return false;
        }
        return true;
    }
    D m=(a+b)*.5,n=(b+c)*.5,p=(c+a)*.5;
    return obscured(scene,faces,e,work,a,m,p,depth-1)&&obscured(scene,faces,e,work,m,b,n,depth-1)&&
        obscured(scene,faces,e,work,n,c,p,depth-1)&&obscured(scene,faces,e,work,p,m,n,depth-1);
}

// Uniform vertices on a subdivided cube projected onto the sphere.
// Expand by the worst facet inradius to enclose the true swept volume.
std::vector<std::array<D,3>> cage(){
    std::vector<std::array<D,3>> mesh;
    double scale=1;
    constexpr int steps=12;
    for(int axis=0;axis<3;++axis)for(int sign:{-1,1}){
        const auto vertex=[&](int x,int y){
            double u=(2*x-steps)/double(steps),v=(2*y-steps)/double(steps),s=double(sign);
            D p=axis==0?D{s,u,v}:axis==1?D{v,s,u}:D{u,v,s};
            return p*(1./length(p));
        };
        for(int x=0;x<steps;++x)for(int y=0;y<steps;++y){
            D a=vertex(x,y),b=vertex(x+1,y),c=vertex(x+1,y+1),d=vertex(x,y+1);
            mesh.push_back({a,b,c});mesh.push_back({a,c,d});
        }
    }
    for(const auto& t:mesh){
        D n=cross(t[1]-t[0],t[2]-t[0]);
        scale=max(scale,length(n)/std::abs(dot(n,t[0])));
    }
    for(auto& t:mesh)for(auto& v:t)v=v*scale;
    return mesh;
}
int axle(RTCScene scene,const std::vector<Face>& faces,Eye e,D hub){
    Work work(faces.size());
    const auto shell=cage();
    for(int mm:{470,440,421,402,384,362,345,326,311,295,275,250}){
        bool passed=true;
        const double r=.001*mm;
        for(const auto& t:shell)if(!obscured(scene,faces,e,work,hub+t[0]*r,hub+t[1]*r,hub+t[2]*r,4)){
            passed=false;
            break;
        }
        if(passed)return mm;
    }
    return 0;
}

// Local camera looks down -Z. We can also discard triangles lying entirely
// behind the eye for all specified yaw and pitch slopes.
bool forward(const Face& f,Eye e,double yaw,double pitch){
    for(D p:f.v){
        D v=p-e.c;
        if(v.z-e.r.z<yaw*(std::abs(v.x)+e.r.x)+pitch*(std::abs(v.y)+e.r.y)+.004)return true;
    }
    return false;
}
}

int main(int argc,char** argv){
    V lens[2];
    int count;
    if(fread(lens,sizeof(V),2,stdin)!=2||fread(&count,4,1,stdin)!=1||count<1||count>2000000)return 1;
    std::vector<V> points(count*3);
    if(fread(points.data(),sizeof(V),points.size(),stdin)!=points.size())return 2;
    std::vector<int> indices(points.size());
    std::iota(indices.begin(),indices.end(),0);
    std::vector<Face> faces(count);
    adjacent(points,faces);
    auto device=rtcNewDevice("threads=3");
    auto scene=makeScene(device,points.data(),int(points.size()),indices.data(),count);
    const Eye driver{wide(lens[0]),{.027,.019,.023}};
    const Eye onboard{wide(lens[1]),{.002,.002,.002}};
    if(argc==2&&!std::strcmp(argv[1],"--axle")){
        V hubs[2];
        uint32_t fixed;
        if(fread(hubs,sizeof(V),2,stdin)!=2||fread(&fixed,4,1,stdin)!=1)return 4;
        for(auto hub:hubs)printf("%d\n",axle(scene,faces,fixed?onboard:driver,wide(hub)));
        rtcReleaseScene(scene);rtcReleaseDevice(device);
        return 0;
    }
    const bool outside=argc==2&&!std::strcmp(argv[1],"--exterior");
    Eye views[8];
    uint32_t n=0;
    if(outside){
        if(fread(&n,4,1,stdin)!=1||n==0||n>8)return 5;
        for(uint32_t j=0;j<n;j++){
            V box[2];
            if(fread(box,sizeof(V),2,stdin)!=2)return 6;
            views[j]={wide(box[0]),wide(box[1])};
        }
    }
    std::vector<uint8_t> tags(count);
    #pragma omp parallel
    {
        Work work(count);
        #pragma omp for schedule(dynamic,128)
        for(int i=0;i<count;i++){
            const auto& f=faces[i];
            if(outside){
                uint8_t mask=0;
                for(uint32_t j=0;j<n;j++){
                    if(hidden(scene,faces,f,views[j],work,i))mask|=1u<<j;
                }
                tags[i]=mask;
                continue;
            }
            uint8_t tag=0;
            if(forward(f,driver,.19,1.05)&&!hidden(scene,faces,f,driver,work,i)){
                tag|=4;
                if(forward(f,driver,.16,.36))tag|=1;
            }
            if(forward(f,onboard,.006,1.05)&&!hidden(scene,faces,f,onboard,work,i)){
                tag|=8;
                if(forward(f,onboard,.006,.42))tag|=2;
            }
            tags[i]=tag;
        }
    }
    rtcReleaseScene(scene);rtcReleaseDevice(device);
    return fwrite(tags.data(),1,tags.size(),stdout)==tags.size()?0:3;
}
