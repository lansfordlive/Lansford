// Original engravings for Lansford: signed-distance scenes, shaded, then cut into variable-width ink lines.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct{float x,y,z;}V;
static inline V v(float x,float y,float z){V r={x,y,z};return r;}
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);} static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline float len(V a){return sqrtf(dot(a,a));} static inline V nor(V a){return mul(a,1/len(a));} static inline V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static inline float mn(float a,float b){return a<b?a:b;} static inline float mx(float a,float b){return a>b?a:b;} static inline float cl(float a,float l,float h){return mn(mx(a,l),h);}
static inline float sst(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static float hsh(float x,float y){float s=sinf(x*127.1f+y*311.7f)*43758.547f;return s-floorf(s);}
static float ns(float x,float y){float i=floorf(x),j=floorf(y),f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);return (hsh(i,j)*(1-f)+hsh(i+1,j)*f)*(1-g)+(hsh(i,j+1)*(1-f)+hsh(i+1,j+1)*f)*g;}
static float fb(float x,float y){return ns(x,y)*.5f+ns(x*2.1f,y*2.1f)*.27f+ns(x*4.3f,y*4.3f)*.15f+ns(x*8.7f,y*8.7f)*.08f;}
static float box(V p,float a,float b,float c,float r){V q=v(fabsf(p.x)-a+r,fabsf(p.y)-b+r,fabsf(p.z)-c+r);return len(v(mx(q.x,0),mx(q.y,0),mx(q.z,0)))+mn(mx(q.x,mx(q.y,q.z)),0)-r;}
static float cylz(V p,float r,float h,float b){float dx=hypotf(p.x,p.y)-r+b,dz=fabsf(p.z)-h+b;return mn(mx(dx,dz),0)+hypotf(mx(dx,0),mx(dz,0))-b;}
static float cyly(V p,float r,float h,float b){return cylz(v(p.x,p.z,p.y),r,h,b);}
static float tor(V p,float R,float r){return hypotf(hypotf(p.x,p.y)-R,p.z)-r;}
static float cap(V p,V a,V b,float r){V pa=sub(p,a),ba=sub(b,a);float h=cl(dot(pa,ba)/dot(ba,ba),0,1);return len(sub(pa,mul(ba,h)))-r;}
static V ry(V p,float a){float c=cosf(a),s=sinf(a);return v(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);} static V rx(V p,float a){float c=cosf(a),s=sinf(a);return v(p.x,c*p.y-s*p.z,s*p.y+c*p.z);} static V rz(V p,float a){float c=cosf(a),s=sinf(a);return v(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
static int S; // scene
typedef struct{float d;int m;}H;
#define U(dist,mat) {float _d=(dist);if(_d<h.d){h.d=_d;h.m=mat;}}
static float hill(float x,float z){return .9f*fb(x*.13f+3,z*.13f)+sst(9,26,z)*(1.8f*fb(x*.1f+7,z*.08f+2));}
static H map(V p){H h={1e9f,0};
 if(S==0){ // vault door standing in ploughed fields, open, with grain and coins
  float g=p.y-hill(p.x,p.z)*sst(3.5f,9,hypotf(p.x,p.z-1.5f))*.8f;float furrow=.045f*sinf(p.x*9.f)*sst(.2f,1.5f,fabsf(p.x)-.9f);U((g-furrow)*.75f,1);
  V q=sub(p,v(0,2.05f,1.6f));
  float ring=mx(cylz(q,2.15f,.42f,.06f),-(hypotf(q.x,q.y)-1.62f));U(ring,2);U(tor(sub(q,v(0,0,-.42f)),1.88f,.075f),3);
  for(int i=0;i<16;i++){float a=i*.3926991f;U(len(sub(q,v(cosf(a)*1.88f,sinf(a)*1.88f,-.46f)))-.085f,3);}
  U(box(sub(p,v(0,.12f,1.5f)),2.5f,.14f,.95f,.03f),4);U(box(sub(p,v(0,.34f,1.55f)),2.1f,.1f,.7f,.03f),4);
  // door leaf swung open on the left hinge
  V d=sub(p,v(-2.12f,2.05f,1.15f));d=ry(d,-.62f);d=sub(d,v(-1.62f,0,0));
  U(cylz(d,1.58f,.2f,.05f),4);U(cylz(sub(d,v(0,0,-.2f)),1.22f,.1f,.03f),2);U(tor(sub(d,v(0,0,-.3f)),1.2f,.045f),3);
  U(tor(sub(d,v(0,0,-.62f)),.62f,.055f),3);U(cylz(sub(d,v(0,0,-.45f)),.16f,.25f,.04f),3);
  for(int i=0;i<5;i++){float a=i*1.2566371f+.3f;U(cap(d,v(0,0,-.62f),v(cosf(a)*.8f,sinf(a)*.8f,-.62f),.035f),3);U(len(sub(d,v(cosf(a)*.82f,sinf(a)*.82f,-.62f)))-.075f,3);}
  for(int i=0;i<12;i++){float a=i*.5235988f;U(cap(d,v(cosf(a)*1.4f,sinf(a)*1.4f,0),v(cosf(a)*1.72f,sinf(a)*1.72f,0),.07f),3);}
  // coins
  static const float cs[7][3]={{1.55f,-.35f,9},{2.15f,-.05f,6},{2.05f,-.75f,4},{1.2f,-.95f,2},{2.75f,-.55f,2},{2.75f,.2f,8},{3.3f,-.1f,4}};
  for(int i=0;i<7;i++){float n=cs[i][2];V c=sub(p,v(cs[i][0],0,cs[i][1]));if(hypotf(c.x,c.z)<.6f){float k=cl(roundf((c.y-.05f)/.1f),0,n-1);float ox=.03f*sinf(k*2.3f+i),oz=.03f*cosf(k*1.7f+i);U(cyly(sub(c,v(ox,.05f+k*.1f,oz)),.29f,.046f,.015f),6);}else U(hypotf(c.x,c.z)-.4f,6);}
  // grain, repeated in rows either side
  if(p.y<2.1f){float sx=.34f,sz=.42f;float ix=floorf(p.x/sx),iz=floorf(p.z/sz);float best=.25f;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){float cx=ix+a,cz=iz+b;float X=(cx+.5f)*sx+(hsh(cx,cz)-.5f)*.16f,Z=(cz+.5f)*sz+(hsh(cz+9,cx)-.5f)*.2f;float ax=fabsf(X);if(!((X<-2.6f&&Z>-4.6f&&Z<-1.9f&&X<-2.6f-.45f*(Z+4.6f))||(X>2.75f&&Z>.9f&&Z<5)||(X<-3.2f&&Z>2.4f&&Z<6)||(X>3.7f&&Z>-2.2f&&Z<1.f)))continue;(void)ax;
    float hh=.62f+.5f*hsh(cx+4,cz),ln=.16f*(hsh(cx,cz+7)-.3f);V A=v(X,0,Z),B=v(X+ln*.5f,hh,Z),C=v(X+ln*1.5f,hh+.33f,Z);float st=cap(p,A,B,.012f);float t=cl((p.y-hh)/.33f,0,1);float ear=cap(p,B,C,.052f+.016f*fabsf(sinf(t*15.7f))-.03f*t);best=mn(best,mn(st,ear));}U(best*.8f,7);}
 }else if(S==1){ // orrery on a stepped plinth
  U(p.y,1);U(cyly(sub(p,v(0,.12f,0)),2.3f,.12f,.04f),4);U(cyly(sub(p,v(0,.34f,0)),1.75f,.12f,.04f),4);U(cyly(sub(p,v(0,.56f,0)),1.2f,.12f,.04f),4);
  float r=.17f+.1f*sst(.9f,.6f,p.y)+.06f*fabsf(sinf(p.y*7))*sst(1.7f,1.4f,p.y);U(cyly(sub(p,v(0,1.45f,0)),r,.95f,.03f)*.8f,3);U(tor(rx(sub(p,v(0,1.2f,0)),1.5707963f),.27f,.07f),3);U(tor(rx(sub(p,v(0,2.3f,0)),1.5707963f),.2f,.06f),3);
  V c=sub(p,v(0,3.15f,0));U(len(c)-.78f,5);
  static const float R[4]={1.12f,1.52f,1.95f,2.36f},A[4]={.5f,-.55f,.25f,-.3f},B[4]={1.12f,1.95f,1.2f,1.86f},P[4]={.4f,3.6f,3.0f,.35f},Q[4]={.22f,.3f,.27f,.4f};
  for(int i=0;i<4;i++){V q=rx(rz(c,A[i]),B[i]);float rr=hypotf(q.x,q.y);float band=mx(fabsf(rr-R[i])-.045f,fabsf(q.z)-.028f);U(band*.9f,3);V s=sub(q,v(cosf(P[i])*R[i],sinf(P[i])*R[i],0));U(len(s)-Q[i],i%2?6:5);if(i==3){float k=hypotf(s.x,s.y*.9f+s.z*.44f);(void)k;V t=rx(s,.5f);U(mx(fabsf(hypotf(t.x,t.y)-.62f)-.1f,fabsf(t.z)-.012f),3);}}
  V m=rz(c,.42f);U(mx(fabsf(hypotf(m.x,m.y)-2.72f)-.07f,fabsf(m.z)-.05f),2);{float a=atan2f(m.y,m.x);float k=roundf(a/.1308997f)*.1308997f;V t=v(m.x-cosf(k)*2.72f,m.y-sinf(k)*2.72f,m.z);U(len(t)-.035f,3);}
  U(cap(c,v(-.9f*sinf(.42f)*3.05f,-cosf(.42f)*2.72f*1.0f,0),v(-.9f*sinf(.42f)*3.05f,-2.72f,0),.05f),3);
  U(cap(m,v(0,-3.0f,0),v(0,3.0f,0),.028f),3);U(len(sub(m,v(0,3.02f,0)))-.1f,3);
  // gear train at the foot
  for(int i=0;i<3;i++){float gx=i==0?1.55f:i==1?2.62f:-2.1f,gz=i==0?-2.5f:i==1?-2.05f:-2.2f,R0=i==0?.72f:i==1?.42f:.6f;int n=i==0?20:i==1?12:16;V q=sub(p,v(gx,.08f+(i==1?.02f:0),gz));float a=atan2f(q.z,q.x)+(i==1?.26f:0);float tooth=.05f*sst(-.3f,.3f,cosf(a*n));float rr=hypotf(q.x,q.z);float gd=mx(rr-R0-tooth,fabsf(q.y)-.08f);gd=mx(gd,-(rr-R0*.62f));U(gd*.8f,2);U(mx(rr-R0*.2f,fabsf(q.y)-.12f),3);for(int k=0;k<4;k++){float b=k*1.5707963f+.4f;U(cap(q,v(0,0,0),v(cosf(b)*R0*.7f,0,sinf(b)*R0*.7f),.045f),2);}}
 }else{ // round hedge maze: free movement inside clear walls
  U(p.y,1);float rr=hypotf(p.x,p.z),a=atan2f(p.z,p.x);
  static const float R[5]={1.05f,1.75f,2.45f,3.15f,3.85f},G[5]={-1.2f,1.9f,-.35f,-2.5f,-1.5707963f};
  for(int i=0;i<5;i++){float da=a-G[i];while(da>3.14159265f)da-=6.2831853f;while(da<-3.14159265f)da+=6.2831853f;float hgt=i==4?.62f:.5f;float w=mx(fabsf(rr-R[i])-.12f,p.y-hgt);float gap=.36f-fabsf(da)*rr;w=mx(w,gap);if(i==4){}U(w*.9f+.012f*ns(p.x*22,p.z*22+p.y*20)*(p.y>.02f)-.006f,8);}
  static const float W[6][2]={{0,.55f},{1,-2.4f},{2,1.1f},{3,-.9f},{2,2.6f},{3,2.0f}};
  for(int i=0;i<6;i++){int k=(int)W[i][0];float b=W[i][1];V q=v(p.x*cosf(b)+p.z*sinf(b),p.y,-p.x*sinf(b)+p.z*cosf(b));float mid=(R[k]+R[k+1])*.5f;U(box(sub(q,v(mid,.25f,0)),.36f,.25f,.1f,.02f),8);}
  // gate
  for(int s=-1;s<=1;s+=2){V q=sub(p,v(s*.62f,0,-3.95f));U(box(sub(q,v(0,.75f,0)),.17f,.75f,.17f,.02f),4);U(box(sub(q,v(0,1.55f,0)),.24f,.07f,.24f,.02f),4);U(len(sub(q,v(0,1.82f,0)))-.2f,5);U(box(sub(q,v(0,.08f,0)),.25f,.08f,.25f,.02f),4);}
  // centre: key on a plinth
  U(cyly(sub(p,v(0,.12f,0)),.62f,.12f,.03f),4);U(cyly(sub(p,v(0,.32f,0)),.42f,.1f,.03f),4);
  V q=sub(p,v(0,.42f,0));q=mul(ry(q,.35f),.86f);U(cap(q,v(0,.0f,0),v(0,1.55f,0),.085f),3);U(tor(sub(q,v(0,2.02f,0)),.42f,.09f),3);U(tor(sub(q,v(0,2.02f,0)),.17f,.05f),3);for(int i=0;i<4;i++){float b=i*1.5707963f+.785f;U(cap(sub(q,v(0,2.02f,0)),v(cosf(b)*.2f,sinf(b)*.2f,0),v(cosf(b)*.4f,sinf(b)*.4f,0),.04f),3);}U(len(sub(q,v(0,1.56f,0)))-.14f,3);U(box(sub(q,v(.24f,.3f,0)),.2f,.09f,.055f,.01f),3);U(box(sub(q,v(.2f,.62f,0)),.16f,.075f,.055f,.01f),3);U(box(sub(q,v(.36f,.42f,0)),.06f,.05f,.055f,.01f),3);
  // the agent: polished sphere on its way in, plus two others
  U(len(sub(p,v(.35f,.3f,-2.8f)))-.27f,6);U(len(sub(p,v(-1.72f,.24f,-1.22f)))-.22f,6);U(len(sub(p,v(1.3f,.2f,.55f)))-.18f,6);
  // cypress ring behind
  for(int i=0;i<9;i++){float b=.35f+i*.305f;V t=sub(p,v(cosf(b)*5.3f,0,sinf(b)*5.3f));float hh=2.3f+.7f*hsh(i,3);float rad=.44f*powf(cl(1-t.y/hh,0,1),.55f)*sst(-.12f,.5f,t.y);U((hypotf(t.x,t.z)-rad-.03f*ns(t.x*14+i,t.y*9))*.6f+(t.y>hh?t.y-hh:0),8);}
 }
 return h;}
static V nrm(V p,float e){float a=map(v(p.x+e,p.y-e,p.z-e)).d,b=map(v(p.x-e,p.y-e,p.z+e)).d,c=map(v(p.x-e,p.y+e,p.z-e)).d,d=map(v(p.x+e,p.y+e,p.z+e)).d;return nor(v(a-b-c+d,-a-b+c+d,-a+b-c+d));}
int main(int n,char**av){S=atoi(av[1]);int W=atoi(av[2]),Hh=W*3/4;const char*out=av[3];
 V ro,ta;float fov;if(S==0){ro=v(1.7f,2.5f,-9.6f);ta=v(-.75f,2.0f,1);fov=.385f;}else if(S==1){ro=v(2.4f,4.3f,-9.8f);ta=v(.1f,2.75f,0);fov=.335f;}else{ro=v(1.5f,4.5f,-9.4f);ta=v(0,.86f,0);fov=.385f;}
 V f=nor(sub(ta,ro)),r=nor(cross(v(0,1,0),f)),u=cross(f,r),L=nor(S==2?v(-.75f,.8f,-.35f):v(-.6f,.75f,-.62f));
 int N=W*Hh;float*T=malloc(N*4),*L1=malloc(N*4),*F=malloc(N*4),*F2=malloc(N*4);V*NN=malloc(N*sizeof(V));int*M=malloc(N*4);
 #pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<Hh;y++)for(int x=0;x<W;x++){int i=y*W+x;float px=(x+.5f-W*.5f)/(Hh*.5f),py=-(y+.5f-Hh*.5f)/(Hh*.5f);V rd=nor(add(f,add(mul(r,px*fov),mul(u,py*fov))));float t=3;H h={0,0};int k;for(k=0;k<260&&t<45;k++){h=map(add(ro,mul(rd,t)));if(h.d<.0006f*t)break;t+=h.d*.85f;}
  if(t>=45||k==260&&h.d>.02f){M[i]=0;T[i]=60;NN[i]=v(0,0,0);float cy=py;float c=fb(px*1.5f+S*5,cy*3.4f+1);L1[i]=.93f-.34f*sst(.47f,.75f,c)*sst(-.2f,.35f,cy);if(S==0){float sd=hypotf(px-.86f,py-.62f);if(sd<.2f)L1[i]=1;}F[i]=y+14*sinf(px*3+fb(px*2,cy*2)*5)*c;F2[i]=0;continue;}
  V p=add(ro,mul(rd,t)),nn=nrm(p,.0012f*t);T[i]=t;NN[i]=nn;M[i]=h.m;float df=mx(dot(nn,L),0);float sh=1,tt=.03f;for(int q=0;q<70&&tt<9;q++){float d=map(add(add(p,mul(nn,.01f)),mul(L,tt))).d;sh=mn(sh,10*d/tt);tt+=cl(d,.015f,.35f);if(sh<.01f)break;}sh=cl(sh,0,1);
  float ao=0;for(int q=1;q<=5;q++){float e=.07f*q;ao+=(e-map(add(p,mul(nn,e))).d)/(1<<q);}ao=cl(1-2.6f*ao,.1f,1);V hv=nor(sub(L,rd));float sp=powf(mx(dot(nn,hv),0),h.m==5||h.m==6||h.m==3?46:14);
  static const float alb[9]={1,.92f,.8f,.95f,.95f,.72f,1,.95f,.6f};float l=alb[h.m]*(.22f*ao+.2f*ao*(.5f+.5f*nn.y)+.72f*df*sh)+sp*sh*.5f;if(h.m==5||h.m==6){V rf=sub(rd,mul(nn,2*dot(rd,nn)));l=l*.75f+.3f*sst(-.1f,.5f,rf.y)*ao;}l=l+(.9f-l)*sst(12,34,t)*.75f;L1[i]=cl(l,0,1);
  // engraving direction follows the form
  float s1,s2;if(h.m==1){s1=S==0?p.x*1.0f+.0f:hypotf(p.x,p.z);s2=p.z;if(S==0){s1=p.z;s2=p.x;}}else if(h.m==5||h.m==6){V c0=S==1&&h.m==5?nn:nn;s1=c0.y+.35f*c0.x;s2=c0.x-.35f*c0.y;s1*=.6f;s2*=.6f;}else if(h.m==8){s1=p.y+.25f*(p.x+p.z)+.05f*ns(p.x*9,p.z*9);s2=p.x-p.z;}else{s1=p.y*.8f+.45f*p.x+.3f*p.z;s2=p.x*.9f-.5f*p.y+.4f*p.z;}F[i]=s1;F2[i]=s2;}
 unsigned char*o=malloc(N);float sc=W/1200.f;
 #pragma omp parallel for
 for(int y=0;y<Hh;y++)for(int x=0;x<W;x++){int i=y*W+x;float ink=0,L0=L1[i];
  if(M[i]==0){float per=11.f*sc;float w=(1-L0)*1.3f-.13f;float ph=fabsf(F[i]/per-floorf(F[i]/per)-.5f)*2;ink=w>0?sst(0,.22f,w-ph*1.0f+.02f):0;}
  else{for(int pass=0;pass<2;pass++){float*G=pass?F2:F;int xa=x>0&&M[i-1]==M[i]?i-1:i,xb=x<W-1&&M[i+1]==M[i]?i+1:i,ya=y>0&&M[i-W]==M[i]?i-W:i,yb=y<Hh-1&&M[i+W]==M[i]?i+W:i;float gx=(G[xb]-G[xa])/mx(xb-xa,1),gy=(G[yb]-G[ya])/mx((yb-ya)/W,1);float g=hypotf(gx,gy);if(g<1e-7f)continue;float want=1/(g*(pass?9.6f:8.4f)*sc);float lg=log2f(want),fl=floorf(lg),fr=lg-fl;float dark=pass?cl(.44f-L0,0,1)*1.75f:cl(1.02f-L0,0,1)*1.02f;for(int o2=0;o2<2;o2++){float fq=powf(2,fl+o2);float ph=G[i]*fq;ph=fabsf(ph-floorf(ph)-.5f)*2;float wd=dark*(o2?1:1.0f);float a=o2?fr:1-fr;float e=mn(.45f,2*g*fq*1.2f);ink=mx(ink,sst(-e,e,wd-ph)*sst(.12f,.62f,a)*(dark>.03f));}}
   }
  // contour
  int R=(int)(1.15f*sc+.5f);float ed=0;for(int d=0;d<4;d++){int xx=x+(d==0?R:d==1?-R:0),yy=y+(d==2?R:d==3?-R:0);if(xx<0||yy<0||xx>=W||yy>=Hh)continue;int j=yy*W+xx;float dt=T[j]-T[i];if(dt>.055f*T[i]*.35f&&M[i])ed=1;if(M[i]&&M[j]&&(M[i]!=M[j]||dot(NN[i],NN[j])<.72f)&&dt>=-.02f)ed=mx(ed,M[i]==7||M[i]==8?.55f:.85f);}
  ink=mx(ink,ed);o[i]=(unsigned char)(255*cl(ink,0,1));}
 FILE*fp=fopen(out,"wb");fprintf(fp,"P5 %d %d 255\n",W,Hh);fwrite(o,1,N,fp);fclose(fp);return 0;}
