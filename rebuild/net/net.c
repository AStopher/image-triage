/* Image Triage. Fixed-shape dual-stream ResNet34, 512 x 512 x 6.
 * No imports, WASI, filesystem, allocator, threads, JIT code generation or I/O.
 * Each instance processes one tensor at a time. Compiler requires WASM SIMD.
 */
#include <wasm_simd128.h>
#include <stdint.h>
typedef v128_t v;
#define load(x) wasm_v128_load(x)
#define store(x,y) wasm_v128_store((x),(y))
#define splat(x) wasm_f32x4_splat(x)
#define add(x,y) wasm_f32x4_add(x,y)
#define sub(x,y) wasm_f32x4_sub(x,y)
#define mul(x,y) wasm_f32x4_mul(x,y)
#define times(x,c) mul(x,splat(c))
#define relu(x) wasm_f32x4_pmax(splat(0),x)
#ifdef ALLOW_FMA
#define madd(a,b,c) wasm_f32x4_relaxed_madd(a,b,c)
#else
#define madd(a,b,c) add(mul(a,b),c)
#endif
#define EXPORT(n) __attribute__((export_name(n)))
#define INLINE static inline __attribute__((always_inline))
#define ALIGN __attribute__((aligned(16)))
static unsigned char params[23000000] ALIGN;
static float input[6*512*512] ALIGN;
static float a[128*128*64] ALIGN, b[256*256*64] ALIGN, tmp[128*128*64] ALIGN;
static float skip[64*64*128] ALIGN;
static float tileX[36*1024*64] ALIGN, tileY[36*1024*64] ALIGN;
static float block[36*512*8] ALIGN;
static float features[640] ALIGN;
static double result[2] ALIGN;
static const unsigned char *cursor;
EXPORT("weights") uintptr_t weights(void) {return (uintptr_t)params;}
EXPORT("input") uintptr_t getinput(void) {return (uintptr_t)input;}
EXPORT("features") uintptr_t getfeatures(void) {return (uintptr_t)features;}
EXPORT("size") int size(void) {return cursor-params;}

// C[n,8] = A[n,k] B[k,8]. n is a multiple of 4. Consecutive floats are output channels.
static __attribute__((noinline)) void mat8(const float *restrict x,const float *restrict w,
                         float *restrict y,int n,int k,int stride){
  for(int i=0;i<n;i+=4){
    v u0=splat(0),u1=splat(0),u2=splat(0),u3=splat(0);
    v t0=splat(0),t1=splat(0),t2=splat(0),t3=splat(0);
    const float *row=x+i*k;
    for(int j=0;j<k;j++){
      v w0=load(w+8*j),w1=load(w+8*j+4);
      v p=splat(row[j]);
      u0=madd(p,w0,u0); t0=madd(p,w1,t0);
      p=splat(row[k+j]);
      u1=madd(p,w0,u1); t1=madd(p,w1,t1);
      p=splat(row[2*k+j]);
      u2=madd(p,w0,u2); t2=madd(p,w1,t2);
      p=splat(row[3*k+j]);
      u3=madd(p,w0,u3); t3=madd(p,w1,t3);
    }
    float *o=y+i*stride;
    store(o,u0);store(o+4,t0);
    store(o+stride,u1);store(o+stride+4,t1);
    store(o+2*stride,u2);store(o+2*stride+4,t2);
    store(o+3*stride,u3);store(o+3*stride+4,t3);
  }
}
INLINE v qload(const int8_t *w){
  return wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(wasm_i16x8_load8x8(w)));
}
INLINE void rowcopy(float *to,const float *from,int width){
  if(width==2){to[0]=from[0];to[1]=from[1];return;}
  for(int c=0;c<width;c+=4)store(to+c,load(from+c));
}
INLINE void rowzero(float *to,int width){
  if(width==2){to[0]=0;to[1]=0;return;}
  for(int c=0;c<width;c+=4)store(to+c,splat(0));
}
// Direct stride-two convolutions: construct local patches once per tile.
// The projection layers are linear, all other downsampling convolutions use ReLU.
static void down(const float *x,float *y,int edge,int ic,int oc,int kernel){
  const int k=ic*kernel*kernel;
  const float *scale=(const float*)cursor,*bias=scale+oc;
  const int8_t *qp=(const int8_t*)(bias+oc);
  cursor=(const unsigned char*)(qp+oc*k);
  int h=edge/2;
  for(int c=0;c<oc;c+=8){
    const int8_t *w=qp+c*k;
    float *r=tileY+c*k;
    for(int j=0;j<k;j++){
      v z=wasm_i16x8_load8x8(w+8*j);
      store(r+8*j,wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(z)));
      store(r+8*j+4,wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(z)));
    }
  }
  int batch=k>512?64:256;
  for(int off=0;off<h*h;off+=batch){
    int n=h*h-off<batch?h*h-off:batch;
    for(int j=0;j<n;j++){
      int px=2*((j+off)%h)-kernel/2,py=2*((j+off)/h)-kernel/2;
      float *dst=tileX+j*k;
      for(int dy=0;dy<kernel;dy++)for(int dx=0;dx<kernel;dx++){
        if((unsigned)(px+dx)<(unsigned)edge && (unsigned)(py+dy)<(unsigned)edge)
          rowcopy(dst,x+((py+dy)*edge+px+dx)*ic,ic);
        else rowzero(dst,ic);
        dst+=ic;
      }
    }
    for(int c=0;c<oc;c+=8)mat8(tileX,tileY+c*k,y+off*oc+c,n,k,oc);
    for(int j=off;j<off+n;j++)for(int c=0;c<oc;c+=4){
      float *dest=y+oc*j+c;
      v z=add(mul(load(dest),load(scale+c)),load(bias+c));
      store(dest,kernel==1?z:relu(z));
    }
  }
}

// F(4x4,3x3) Winograd transforms. Each vector holds four independent channels.
INLINE void data1(v *y,v x0,v x1,v x2,v x3,v x4,v x5) {
  v z0=sub(x4,times(x2,4)), z1=sub(x3,times(x1,4));
  v z2=sub(x4,x2),z3=times(sub(x3,x1),2);
  y[0]=add(times(sub(x0,x2),4),z2); y[1]=add(z0,z1); y[2]=sub(z0,z1);
  y[3]=add(z2,z3);y[4]=sub(z2,z3);y[5]=add(times(sub(x1,x3),4),sub(x5,x3));
}
INLINE void weight1(v *y,v l,v m,v r){
  v a1=add(l,r),a2=add(l,times(r,4));
  y[0]=times(l,0.25f);y[1]=times(add(a1,m),-1.f/6);y[2]=times(sub(a1,m),-1.f/6);
  y[3]=times(add(a2,times(m,2)),1.f/24);y[4]=times(sub(a2,times(m,2)),1.f/24);y[5]=r;
}
INLINE void out1(v *y,v x0,v x1,v x2,v x3,v x4,v x5){
  v a1=add(x1,x2),b1=sub(x1,x2),a2=add(x3,x4),b2=sub(x3,x4);
  y[0]=add(x0,add(a1,a2)); y[1]=add(b1,times(b2,2));
  y[2]=add(a1,times(a2,4)); y[3]=add(add(b1,times(b2,8)),x5);
}
static void input_tiles(const float *x,int n,int ch){
  const int area=n*n/16;
  for(int ty=0;ty<n;ty+=4)for(int tx=0;tx<n;tx+=4){
    int index=(ty/4)*(n/4)+tx/4;
    for(int c=0;c<ch;c+=4){
      v d[6][6],s[6],out[6];
      for(int dy=0;dy<6;dy++){
        int y=ty+dy-1;
        for(int dx=0;dx<6;dx++){
          int p=tx+dx-1;
          s[dx]=((unsigned)y<(unsigned)n&&(unsigned)p<(unsigned)n)?load(x+(y*n+p)*ch+c):splat(0);
        }
        data1(d[dy],s[0],s[1],s[2],s[3],s[4],s[5]);
      }
      for(int j=0;j<6;j++){
        data1(out,d[0][j],d[1][j],d[2][j],d[3][j],d[4][j],d[5][j]);
        for(int i=0;i<6;i++)store(tileX+((i*6+j)*area+index)*ch+c,out[i]);
      }
    }
  }
}
static void weight_tiles(const int8_t *q,int ch){
  for(int c=0;c<ch;c++)for(int lane=0;lane<8;lane+=4){
    v first[3][6],out[6];
    for(int i=0;i<3;i++){
      const int8_t *src=q+8*(i*3*ch+c)+lane;
      weight1(first[i],qload(src),qload(src+8*ch),qload(src+16*ch));
    }
    for(int j=0;j<6;j++){
      weight1(out,first[0][j],first[1][j],first[2][j]);
      for(int i=0;i<6;i++)store(block+((i*6+j)*ch+c)*8+lane,out[i]);
    }
  }
}
static void output_tiles(float *y,const float *r,int n,int ch,const float *scale,const float *bias){
  const int area=n*n/16;
  for(int ty=0;ty<n;ty+=4)for(int tx=0;tx<n;tx+=4){
    int index=(ty/4)*(n/4)+tx/4;
    for(int c=0;c<ch;c+=4){
      v t[6][4],out[4];
      for(int i=0;i<6;i++){
        const float *p=tileY+(i*6*area+index)*ch+c;
        const int step=area*ch;
        out1(t[i],load(p),load(p+step),load(p+2*step),load(p+3*step),load(p+4*step),load(p+5*step));
      }
      v a0=load(scale+c),b0=load(bias+c);
      for(int j=0;j<4;j++){
        out1(out,t[0][j],t[1][j],t[2][j],t[3][j],t[4][j],t[5][j]);
        for(int i=0;i<4;i++){
          int pos=((ty+i)*n+tx+j)*ch+c;
          v z=add(mul(out[i],a0),b0);
          if(r)z=add(z,load(r+pos));
          store(y+pos,relu(z));
        }
      }
    }
  }
}
static void same(const float *x,float *y,const float *r,int n,int ch){
  const int area=n*n/16;
  const float *scale=(const float*)cursor,*bias=scale+ch;
  const int8_t *q=(const int8_t*)(bias+ch);
  cursor=(const unsigned char*)(q+9*ch*ch);
  input_tiles(x,n,ch);
  for(int c=0;c<ch;c+=8){
    weight_tiles(q+9*c*ch,ch);
    for(int h=0;h<36;h++)mat8(tileX+h*area*ch,block+h*ch*8,tileY+h*area*ch+c,area,ch,ch);
  }
  output_tiles(y,r,n,ch,scale,bias);
}
static void maxpool(void){
  for(int ty=0;ty<128;ty++)for(int tx=0;tx<128;tx++)for(int c=0;c<64;c+=4){
    v best=splat(0);
    for(int y=ty*2-1;y<=ty*2+1;y++)for(int x=tx*2-1;x<=tx*2+1;x++)
      if(y>=0&&x>=0)best=wasm_f32x4_pmax(best,load(b+(y*256+x)*64+c));
    store(a+(ty*128+tx)*64+c,best);
  }
}
static void pool(const float *x,float *out,int pixels,int ch){
  for(int c=0;c<ch;c++){
    double sum=0;
    for(int j=0;j<pixels;j++)sum+=x[j*ch+c];
    out[c]=(float)(sum/pixels);
  }
}
static void classify(void){
  const float *w1=(const float*)cursor,*b1=w1+256*640,*w2=b1+256,*b2=w2+256;
  double score=*b2;
  for(int i=0;i<256;i++){
    double z=b1[i];
    for(int j=0;j<640;j++)z+=(double)w1[640*i+j]*features[j];
    if(z>0)score+=w2[i]*z;
  }
  const double *head=(const double*)(((uintptr_t)(b2+1)+7)&~(uintptr_t)7);
  cursor=(const unsigned char*)(head+642);
  double margin=head[640]-head[641];
  for(int j=0;j<640;j++)margin+=head[j]*features[j];
  result[0]=score;result[1]=margin;
}
EXPORT("infer") uintptr_t infer(void){
  const int pixels=512*512;
  cursor=params;
  for(int i=0;i<pixels;i++)for(int c=0;c<4;c++)a[4*i+c]=input[c*pixels+i];
  down(a,b,512,4,64,7);
  maxpool();
  const int schedule[4]={3,4,6,3};
  float *x=a,*y=b;
  int ch=64,n=128;
  for(int stage=0;stage<4;stage++){
    for(int i=0;i<schedule[stage];i++){
      const float *r=x;
      if(stage&&i==0){
        down(x,tmp,n,ch,2*ch,3);down(x,skip,n,ch,2*ch,1);
        n/=2;ch*=2;r=skip;
      }else same(x,tmp,0,n,ch);
      same(tmp,y,r,n,ch);
      float *previous=x;x=y;y=previous;
    }
  }
  pool(x,features,16*16,512);
  for(int i=0;i<pixels;i++)for(int c=0;c<2;c++)a[2*i+c]=input[(c+4)*pixels+i];
  down(a,b,512,2,32,5);
  down(b,a,256,32,64,3);
  down(a,tmp,128,64,128,3);
  pool(tmp,features+512,64*64,128);
  classify();
  return (uintptr_t)result;
}
