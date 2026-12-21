"""Offline only. Convert the pinned unmodified checkpoint to a compact weight stream."""
import torch, json, hashlib, argparse, zlib, numpy as np, struct
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument('repo',type=Path)
parser.add_argument('--out',type=Path,default=Path(__file__).parent/'params.bin')
args=parser.parse_args()
def read(name,sha):
    raw=(args.repo/name).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=sha:raise ValueError(name+' checksum')
    return raw
read('model.pt','8e910c0e32f86c69761d85ff884dbe0c37e25feac501454080b1ab63fde46496')
head=json.loads(read('head.json','5b3e0d9c7dcc8c38959c46e37402a8e6d41ef5dc8777eca51d40942080b5c4b9'))
assert head['alpha']==0 and len(head['weights'])>=640 and not any(head['weights'][640:])
m=torch.load(args.repo/'model.pt',weights_only=True,map_location='cpu')['model_state']
s={k:v.numpy() for k,v in m.items()}
out=bytearray()
def add(a):
    out.extend(np.ascontiguousarray(a).tobytes())
def conv(prefix,norm):
    w=s[prefix+'.weight']
    n=len(w)
    # Symmetric, per-output-channel weight compression. Keep the post-convolution
    # affine parameters and all activation tensors in floating point.
    scales=np.maximum(np.max(np.abs(w),axis=(1,2,3))/127.,np.float32(1e-25))
    normscale=s[norm+'.weight']/np.sqrt(s[norm+'.running_var']+1.e-5)
    offset=s[norm+'.bias']+(s.get(prefix+'.bias',0)-s[norm+'.running_mean'])*normscale
    q=np.clip(np.rint(w/scales[:,None,None,None]),-127,127).astype(np.int8)
    add(np.asarray(scales*normscale,dtype='<f4'))
    add(np.asarray(offset,dtype='<f4'))
    add(q.transpose(0,2,3,1).reshape(n//8,8,-1).transpose(0,2,1))
conv('spatial.conv1','spatial.bn1')
for stage,count in enumerate([3,4,6,3]):
    for i in range(count):
        key=f'spatial.layer{stage+1}.{i}.'
        conv(key+'conv1',key+'bn1')
        if stage and i==0:conv(key+'downsample.0',key+'downsample.1')
        conv(key+'conv2',key+'bn2')
for i in (0,3,6):conv('freq.'+str(i),'freq.'+str(i+1))
# Keep small fully connected layers in FP32, no further quantization.
for i in (0,3):
    for key in ('weight','bias'):add(s[f'classifier.{i}.{key}'].astype('<f4'))
out.extend(bytes((-len(out))%8))
add(np.array(head['weights'][:640]+[head['bias'],head['threshold']],dtype='<f8'))
packed=zlib.compress(bytes(out),9)
args.out.write_bytes(packed)
print('weights',len(out),'compressed',len(packed),'sha256',hashlib.sha256(packed).hexdigest())
