attribute mat4 aFrame;
attribute vec4 aShape;  // half length, half span, separation height, crown
attribute vec4 aGuide;  // stagnation height, roof stations, sine of bank
attribute vec3 aPressure; // nose, canopy, wake
attribute vec4 aThrust; // intensity, ignition, airspeed, crossflow slope
attribute vec4 aPulse;  // sweep plane, flow phase, release, low quality
attribute vec3 aTint;
varying vec4 vBand;
varying vec4 vFlux;
varying vec3 vTint;
varying vec3 vSurface;

// The rounded stagnation region floats ahead of the body. Flow divides
// laterally first, then accelerates over the canopy on a longer arc.
float lead(){
  return aShape.x+.24+aShape.y*(.48+.21*aThrust.z+.165*aThrust.y);
}
float reach(){
  return lead()+aShape.x+1.95+1.25*aThrust.z+.72*aThrust.y+1.04*aPulse.z;
}

vec3 shell(float u,float v){
  float kick=aThrust.y, speed=aThrust.z;
  float L=aShape.x, W=aShape.y;
  float distance=u*reach();
  float z=distance-lead();
  float tip=clamp(distance/(lead()-.76*L),0.,1.);
  float nose=sqrt(tip*(2.-tip));
  float rise=clamp(distance/(lead()+aGuide.y+.38),0.,1.);
  float dome=mix(smoothstep(0.,1.,rise),sqrt(rise*(2.-rise)),.69);
  float fore=1.-smoothstep(-L,aGuide.y,z);
  float taper=smoothstep(aGuide.z,L+.21,z);
  float aft=smoothstep(L-.39,L+1.63,z);
  float outside=smoothstep(L-.16,L+2.87,z);
  // Open the stream around the A-pillars before it meets the mirrors.
  float shoulder=smoothstep(-L,aGuide.y-.61,z)*(1.-smoothstep(aGuide.y-.27,aGuide.z+.53,z));
  float wave=sin(u*12.-aPulse.y*5.1+3.*v);
  float height=mix(aShape.w+.21,aShape.z+.36,taper)+.11*kick+.047*speed;
  float floorY=W<.7?.22:.106;
  float width=W+.114+.054*speed+.079*kick+.072*fore+.085*taper+.087*shoulder+.025*aPulse.w;
  width+=(.29+.19*speed+.34*kick+.32*aPulse.z)*outside;
  width+=(.012+.026*fore+.04*outside)*wave;
  float angle=v*1.570796;
  float s=sin(angle), c=cos(angle);
  // Flatten the upper arc after the nose. This gives even the shorter
  // low-detail chords room over a high wing or an outside mirror.
  float spread=(1.-fore)*.07+.025*shoulder;
  float x=width*s*(1.+(.23+spread)*c*c)*nose;
  float y=floorY+(height-floorY)*c*(1.+(.34+spread)*s*s);
  y=mix(aGuide.x,y,dome)+.041*fore*nose*wave;
  z+=fore*nose*nose*(.21*s*s+.044*wave);
  float pivot=W<.7?.54:0.;
  x+=windOffset(z,aShape.xy,aThrust.w)-aGuide.w*(y-pivot)*dome*(1.-taper);

  // The two shoulder streams peel off into counter-rotating vortices.
  // A yawed vehicle lifts the windward one and draws the lee one in.
  float windward=-s*aThrust.w;
  float roll=.37+2.12*max(0.,z-L)+3.18*(abs(v)-.58)+.18*wave;
  float curl=aft*smoothstep(.12,.53,abs(v))*(1.-smoothstep(.76,1.,abs(v)));
  float radius=curl*(.105+.066*speed+.055*kick)*(1.+.46*windward);
  x+=s*(radius*sin(roll)+.16*windward*curl);
  y+=radius*cos(roll)+.22*windward*curl+aft*c*(.086*wave+.18*kick-.11);
  return vec3(x,y,z);
}

vec3 filament(float u,float side,float band){
  float rim=band==1.?.59+.037*sin(5.4*u):.90-.062*u;
  if(band==5.) rim=.249+.158*smoothstep(.19,.62,u);
  bool bow=band==3.||band==4.;
  vec3 q=shell(bow?(aPulse.x+lead())/reach():u,side*(bow?u:rim));
  if(band==5.){
    // A thread of air that has crossed the roof rolls into the lower
    // pressure wake just inside each of the two main shoulder streams.
    float aft=q.z-aShape.x;
    float windward=-side*aThrust.w;
    float spin=1.84*aft+.54-.31*sin(3.2*aPulse.y-7.*u+side);
    float shed=smoothstep(-.18,1.61,aft);
    q.x+=side*shed*(.138*cos(spin)-.154+.067*windward);
    q.y+=shed*(.101*sin(spin)-.21+.094*windward);
  } else if(bow){
    // The leading wave rides the same plane as the sweep in the paint.
    float release=smoothstep(-2.6,3.42,aPulse.x);
    q.x+=side*(.045+.52*release*release+.09*(band-3.))*u;
    q.y+=(.035+.21*release)*(1.-u);
    q.z=aPulse.x+.54*q.y-.39*abs(q.x)+release*(1.15*u*u-.39)-.24*(band-3.);
  }
  return q;
}

void main(){
  float u=position.x;
  float v=position.y;
  float band=abs(position.z);
  float side=sign(position.z);
  float kick=aThrust.y;
  mat4 worldView=viewMatrix*aFrame;
  float gain=aThrust.x;
  vec3 p;
  vec3 local;
  vSurface=vec3(0.);
  if(band==0.){
    local=shell(u,v);
    p=(worldView*vec4(local,1.)).xyz;
    vec3 along=shell(u+.006,v)-local;
    vec3 across=shell(u,v+.006)-local;
    vec3 n=mat3(worldView)*cross(along,across);
    float grazing=1.-abs(dot(n,p))*inversesqrt(max(.00000000001,dot(n,n)*dot(p,p)));
    vSurface=vec3(grazing,local.z-.54*local.y+.39*abs(local.x)-aPulse.x,local.z/aShape.x);
  } else {
    vec3 slope;
    float weight=band==1.?.135:band==3.?.126:band==5.?.107:.082;
    if(band>5.){
      // Splinters separate from the moving skin at different heights.
      float seed=fract((band-1.)*.618034+side*.147);
      float cycle=aPulse.y*(1.46+.73*seed)+fract((band-1.)*.377+side*.35);
      float t=fract(cycle);
      float scatter=fract(floor(cycle)*.729+seed*11.19);
      float lane=side*(.38+.55*seed);
      float path=.125+.81*t;
      local=shell(path,lane);
      slope=normalize(shell(path+.01,lane)-local);
      local.x+=side*(.024+scatter*t*(.23+.31*kick));
      local+=slope*u*(.12+.45*scatter+.27*kick);
      gain*=smoothstep(.0,.14,t)*(1.-smoothstep(.48,1.,t))*(.49+kick)*(.68+.84*seed);
      weight=.035+.039*seed;
    } else {
      local=filament(u,side,band);
      slope=filament(u+.008,side,band)-filament(u-.008,side,band);
      if(band==5.) gain*=.84-.24*side*aThrust.w;
      else if(band>2.) gain*=smoothstep(-3.31,-1.92,aPulse.x)*(1.-smoothstep(1.32,3.59,aPulse.x));
    }
    p=(worldView*vec4(local,1.)).xyz;
    // Expand perpendicular to the projected curve, including in a drift.
    vec3 tangent=mat3(worldView)*slope;
    vec2 axis=p.xy*tangent.z-p.z*tangent.xy;
    vec2 across=vec2(-axis.y,axis.x)*inversesqrt(max(.000001,dot(axis,axis)));
    p.xy+=across*v*weight*(.88+.29*kick+.16*u);
  }
  // Sample the same travelling pressure for the membrane, the short
  // filaments, and the expanding bow. A release peels away nose first.
  float t=smoothstep(-lead()+.16,aShape.x+2.15,local.z);
  float pressure=mix(mix(aPressure.x,aPressure.y,t),mix(aPressure.y,aPressure.z,t),t);
  gain*=smoothstep(.012,1.,pressure);
  vBand=vec4(u,v,position.z,gain*smoothstep(2.1,3.37,-p.z));
  vFlux=vec4(kick,aPulse.xyw);
  vTint=aTint;
  gl_Position=projectionMatrix*vec4(p,1.);
}
