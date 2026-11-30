import numpy as np,sys
N=int(sys.argv[1])
s=np.ones(N+1,bool);s[:2]=False
for i in range(2,int(N**.5)+1):
    if s[i]: s[i*i::i]=False
P=np.nonzero(s)[0]
pc=np.zeros(N+1,np.int8)
for b in range(N.bit_length()): pc+=((np.arange(N+1)>>b)&1).astype(np.int8)
K=np.full(N+1,127,np.int16)
K[P]=0
rem=np.nonzero(~s)[0]; rem=rem[rem>=2]
for n in rem:
    q=P[P<=n]
    K[n]=pc[n-q].min()
Kk=K[2:]
hist={int(k):int((Kk==k).sum()) for k in np.unique(Kk)}
print("N",N,"max k",int(Kk.max()),"hist",hist)
print("least n reaching max:",int(np.argmax(Kk==Kk.max()))+2, " count of n needing 3:",hist.get(3,0)," needing >=4:",sum(v for k,v in hist.items() if k>=4))
big=[int(i)+2 for i in np.nonzero(Kk>=3)[0]][-5:]
print("largest n needing >=3 below N:",big)
