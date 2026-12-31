// gcc -O3 -march=native -ffast-math -fopenmp -shared
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
typedef struct{float lo[3],hi[3];int l,n;}Nd;
static Nd*N;static int*ID;static const float*V;static float*C;static int nn;
static void bb(Nd*d,int s,int n){for(int k=0;k<3;k++){d->lo[k]=1e9;d->hi[k]=-1e9;}for(int i=s;i<s+n;i++)for(int v=0;v<3;v++)for(int k=0;k<3;k++){float q=V[9*ID[i]+3*v+k];if(q<d->lo[k])d->lo[k]=q;if(q>d->hi[k])d->hi[k]=q;}}
static void bld(int me,int s,int n){Nd*d=&N[me];bb(d,s,n);if(n<=4){d->l=s;d->n=n;return;}int ax=0;float e=-1;for(int k=0;k<3;k++){float w=d->hi[k]-d->lo[k];if(w>e){e=w;ax=k;}}float m=.5f*(d->lo[ax]+d->hi[ax]);int i=s,j=s+n-1;while(i<=j){if(C[3*ID[i]+ax]<m)i++;else{int t=ID[i];ID[i]=ID[j];ID[j]=t;j--;}}int a=i-s;if(a==0||a==n)a=n/2;int L=nn;nn+=2;N[me].l=L;N[me].n=0;bld(L,s,a);bld(L+1,s+a,n-a);}
void init(const float*v,int nt){V=malloc(nt*36);memcpy((void*)V,v,nt*36);C=malloc(nt*12);ID=malloc(nt*4);N=malloc(sizeof(Nd)*(2*nt+4));for(int i=0;i<nt;i++){ID[i]=i;for(int k=0;k<3;k++)C[3*i+k]=(v[9*i+k]+v[9*i+3+k]+v[9*i+6+k])/3;}nn=1;bld(0,0,nt);}
static int hit(const float*o,const float*d,float*tm,int any){float iv[3]={1/d[0],1/d[1],1/d[2]};int st[64],sp=0,r=-1;st[sp++]=0;while(sp){Nd*q=&N[st[--sp]];float a=0,b=*tm;for(int k=0;k<3;k++){float t0=(q->lo[k]-o[k])*iv[k],t1=(q->hi[k]-o[k])*iv[k];if(t0>t1){float t=t0;t0=t1;t1=t;}if(t0>a)a=t0;if(t1<b)b=t1;}if(a>b)continue;if(q->n){for(int i=q->l;i<q->l+q->n;i++){const float*p=V+9*ID[i];float e1[3],e2[3],h[3],s[3],Q[3];for(int k=0;k<3;k++){e1[k]=p[3+k]-p[k];e2[k]=p[6+k]-p[k];s[k]=o[k]-p[k];}h[0]=d[1]*e2[2]-d[2]*e2[1];h[1]=d[2]*e2[0]-d[0]*e2[2];h[2]=d[0]*e2[1]-d[1]*e2[0];float A=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2];if(fabsf(A)<1e-12f)continue;float f=1/A,u=f*(s[0]*h[0]+s[1]*h[1]+s[2]*h[2]);if(u<0||u>1)continue;Q[0]=s[1]*e1[2]-s[2]*e1[1];Q[1]=s[2]*e1[0]-s[0]*e1[2];Q[2]=s[0]*e1[1]-s[1]*e1[0];float w=f*(d[0]*Q[0]+d[1]*Q[1]+d[2]*Q[2]);if(w<0||u+w>1)continue;float t=f*(e2[0]*Q[0]+e2[1]*Q[1]+e2[2]*Q[2]);if(t>1e-4f&&t<*tm){*tm=t;r=ID[i];if(any)return r;}}}else{st[sp++]=q->l;st[sp++]=q->l+1;}}return r;}
void vis(const float*o,const float*t,int n,uint8_t*out){
#pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<n;i++){float d[3],l=0;for(int k=0;k<3;k++){d[k]=t[3*i+k]-o[3*i+k];l+=d[k]*d[k];}l=sqrtf(l);for(int k=0;k<3;k++)d[k]/=l;float T=l-1e-3f;out[i]=hit(o+3*i,d,&T,1)<0;}}
static inline float rnd(uint32_t*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return (*s>>8)*(1.f/16777216.f);}
static void hemi(const float*n,uint32_t*s,float*d){float u=rnd(s),p=6.2831853f*rnd(s),r=sqrtf(u),x=r*cosf(p),y=r*sinf(p),z=sqrtf(1-u);float a[3]={0,0,0};a[fabsf(n[0])<.8f?0:1]=1;float t[3]={a[1]*n[2]-a[2]*n[1],a[2]*n[0]-a[0]*n[2],a[0]*n[1]-a[1]*n[0]};float l=1/sqrtf(t[0]*t[0]+t[1]*t[1]+t[2]*t[2]);for(int k=0;k<3;k++)t[k]*=l;float b[3]={n[1]*t[2]-n[2]*t[1],n[2]*t[0]-n[0]*t[2],n[0]*t[1]-n[1]*t[0]};for(int k=0;k<3;k++)d[k]=x*t[k]+y*b[k]+z*n[k];}
// emitters: ch, o3,u3,v3,n3,weight  (14 floats) ; ne per channel sampled proportional uniformly
void bake(const float*P,const float*Nm,int np,const float*TN,const float*alb,const float*em,int ne,int nch,int spp,int bounces,float*out){
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<np;i++){uint32_t s=i*7919u+12345u;for(int k=0;k<8;k++)rnd(&s);double acc[4]={0,0,0,0},ao=0;
  for(int q=0;q<spp;q++){float o[3],n[3],thr=1;for(int k=0;k<3;k++){n[k]=Nm[3*i+k];o[k]=P[3*i+k]+n[k]*.02f;}
   for(int b=0;b<=bounces;b++){
    for(int e=0;e<ne;e++){const float*E=em+14*e;float u=rnd(&s),v=rnd(&s),l=0,d[3];for(int k=0;k<3;k++){d[k]=E[1+k]+E[4+k]*u+E[7+k]*v-o[k];l+=d[k]*d[k];}float L=sqrtf(l);for(int k=0;k<3;k++)d[k]/=L;float c0=n[0]*d[0]+n[1]*d[1]+n[2]*d[2],c1=-(E[10]*d[0]+E[11]*d[1]+E[12]*d[2]);if(c0<=0||c1<=0)continue;float T=L-.01f;if(hit(o,d,&T,1)>=0)continue;float g=c0*c1/(l+.02f);acc[(int)E[0]]+=thr*E[13]*g;}
    float d[3];hemi(n,&s,d);float T=1e9f;int h=hit(o,d,&T,0);if(h<0)break;if(b==0)ao+=T>5?1:T/5;
    float f=TN[3*h]*d[0]+TN[3*h+1]*d[1]+TN[3*h+2]*d[2];for(int k=0;k<3;k++){o[k]+=d[k]*T;n[k]=f<0?TN[3*h+k]:-TN[3*h+k];o[k]+=n[k]*.005f;}thr*=alb[h];if(thr<.02f)break;}}
  for(int c=0;c<nch;c++)out[(nch+1)*i+c]=acc[c]/spp;out[(nch+1)*i+nch]=ao/spp;}}
