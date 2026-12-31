// gcc -O3 -shared -fPIC : ortho rasterizer w/ zbuffer + texture
#include <math.h>
#include <stdint.h>
void rast(const float*P,const float*UV,int nt,const uint8_t*T,int tw,int th,uint8_t*out,float*zb,int W,int H,float dmin,float dmax,int flip){
 for(int t=0;t<nt;t++){const float*a=P+9*t,*b=a+3,*c=a+6;const float*u=UV+6*t;
  float ar=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]); if(fabsf(ar)<1e-9)continue;
  int x0=floorf(fminf(a[0],fminf(b[0],c[0]))),x1=ceilf(fmaxf(a[0],fmaxf(b[0],c[0])));
  int y0=floorf(fminf(a[1],fminf(b[1],c[1]))),y1=ceilf(fmaxf(a[1],fmaxf(b[1],c[1])));
  if(x0<0)x0=0;if(y0<0)y0=0;if(x1>=W)x1=W-1;if(y1>=H)y1=H-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
   float w1=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/ar, w2=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/ar,w0=1-w1-w2;
   if(w0<-1e-4||w1<-1e-4||w2<-1e-4)continue;
   float z=w0*a[2]+w1*b[2]+w2*c[2]; if(z<dmin||z>dmax)continue; int i=y*W+x; if(z>=zb[i])continue; zb[i]=z;
   float uu=(w0*u[0]+w1*u[2]+w2*u[4])*tw, vv=(1-(w0*u[1]+w1*u[3]+w2*u[5]))*th; int X=uu,Y=vv; if(X<0)X=0;if(Y<0)Y=0;if(X>=tw)X=tw-1;if(Y>=th)Y=th-1;
   for(int k=0;k<3;k++)out[3*i+k]=T[3*(Y*tw+X)+k];
  }}}
