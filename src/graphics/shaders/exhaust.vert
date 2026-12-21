attribute vec4 aSource; // nozzle position and plume radius
attribute vec4 aFlow;   // world-space exhaust axis and length
attribute vec4 aFlame;  // power, seed, engine type, ignition
attribute vec4 aTint;   // emissive paint colour and nitro blend
uniform float uClock;
varying vec4 vFlame;
varying vec4 vTint;
varying vec3 vLocal;
varying vec3 vRay;
varying float vDetail;

void main(){
  vec3 axis=aFlow.xyz;
  vec3 eye=cameraPosition-aSource.xyz;
  float range=length(eye);
  vFlame=aFlame;
  vTint=aTint;
  vFlame.x*=(1.+.22*aFlame.w)*(1.-smoothstep(65.,125.,range));
  vFlame.w=.06*sin(10.*uClock+aFlame.y);
  vDetail=1.-smoothstep(12.,32.,range);
  if(position.z>1.5){
    // A slight depth bias keeps the nozzle lip from slicing the glow.
    vec4 p=viewMatrix*vec4(aSource.xyz+axis*.045,1.);
    p.xy+=position.xy*vec2(5.2,3.9)*aSource.w;
    p.z+=.075;
    vLocal=position;
    vRay=vec3(0.);
    gl_Position=projectionMatrix*p;
  } else {
    vec3 up=abs(axis.y)<.99?vec3(0.,1.,0.):vec3(0.,0.,1.);
    vec3 across=normalize(cross(up,axis));
    mat3 frame=mat3(across,cross(axis,across),axis);
    vec3 size=vec3(aSource.ww,aFlow.w);
    vLocal=position*vec3(1.69,1.69,1.);
    vRay=vLocal-(eye*frame)/size;
    vec3 p=aSource.xyz+frame*(vLocal*size);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
}
