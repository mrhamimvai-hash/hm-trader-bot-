ffmpeg -v error -y -i dl/bengal.mp3 -i dl/pujipor.mp3 -i dl/doyel.mp3 -i dl/koel.mp3 -i dl/robin2.mp3 -i dl/bdmorning.mp3 -filter_complex "
[0]aformat=channel_layouts=stereo,atrim=8:72,asetpts=PTS-STARTPTS,highpass=f=450,volume=9dB[a];
[1]aformat=channel_layouts=stereo,atrim=1:49,asetpts=PTS-STARTPTS,highpass=f=350,lowpass=f=9000,volume=-7dB,aloop=1:2e9,atrim=0:64[b];
[2]aformat=channel_layouts=mono,atrim=0:64,asetpts=PTS-STARTPTS,highpass=f=900,volume=23dB,pan=stereo|c0=.95*c0|c1=.45*c0,aecho=.9:.5:55|130:.16|.09[c];
[3]aformat=channel_layouts=mono,highpass=f=350,volume=5dB,apad=whole_dur=21,aloop=3:2e9,adelay=5200,atrim=0:64,pan=stereo|c0=.35*c0|c1=.9*c0,aecho=.9:.5:90|210:.25|.14[d];
[4]aformat=channel_layouts=mono,highpass=f=900,volume=-11dB,adelay=33000,pan=stereo|c0=.3*c0|c1=.8*c0,aecho=.9:.5:70|180:.25|.12[e];
[5]aformat=channel_layouts=mono,atrim=20:84,asetpts=PTS-STARTPTS,highpass=f=1200,volume=-6dB,pan=stereo|c0=.7*c0|c1=.6*c0[f];
[a][b][c][d][e][f]amix=inputs=6:normalize=0:duration=longest,atrim=0:60,alimiter=limit=.8,loudnorm=I=-21:TP=-2:LRA=11,afade=t=in:d=1.5,afade=t=out:st=57:d=3,aresample=44100" -ar 44100 birds.wav
