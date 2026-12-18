// Camera-relative geometry, in metres. Keep its focal length independent of
// speed FOV. The horizon matches the offset used by the driver's world camera.
attribute vec4 surface;
uniform float uAspect;
uniform float uOffset;
uniform bool uCompactNav;
uniform vec4 uWipe;
uniform vec4 uMount;
uniform vec4 uDash;
uniform vec4 uHead;
uniform float uDraft;
uniform vec2 uPedals;
varying vec3 vEye;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;

void main(){
  float group=floor(surface.w/32.);
  float kind=surface.w-group*32.;
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  vNormal=mat3(modelMatrix)*normal;
  vData=vec4(surface.rgb,kind);
  vUV=uv;
  vLocal=position;
  // Centre the speed, gear and nitro readouts as the digit count changes.
  if(kind>=5. && kind<=12.) {
    float value=kind<8. ? uDash.x : uDash.z;
    float divisor=kind==5.||kind==9. ? 100. : kind==6.||kind==10. ? 10. : 1.;
    if(kind!=8.) {
      float missing=value<10. ? 2. : value<100. ? 1. : 0.;
      p.x-=missing*(kind<8. ? .016 : .0085);
      if(divisor>1. && value<divisor) p.x=0.;
    }
    if(kind!=12.) {
      float digit=kind==8. ? (uDash.y<0.?10.:uDash.y) : mod(floor(value/divisor),10.);
      vUV.x=(digit+uv.x)/12.;
      vUV.y=.75+.25*uv.y;
    }
  }
  if((kind>=9. && kind<=12.) || kind==14.)
    vData.rgb=mix(vData.rgb,vec3(1.05,1.5,.12),uDraft);
  if(kind==13. && uv.x>uDash.w) vData.rgb*=.16;
  if(kind==14. && uv.x>uDash.z*.01) vData.rgb*=.13;
  if(kind==21. || kind==22.) {
    if(uv.x>(kind==21.?uPedals.x:uPedals.y)) vData.rgb=vec3(.26,.30,.39);
    vData.a=3.;
  }
  // The pillars meet the edges of the viewport. The two mirrors retain their
  // aspect ratio on wide displays. The wheel and its gauges stay together.
  const float ref=1.7777778;
  float lens=max(1.16,uAspect);
  if(group==1. || group>=3.) lens=ref;
  if(group==2.) lens=max(position.x < 0. ? 1.52 : 1.30,uAspect);
  // Keep the route the same size when touch pedals would cover the panel.
  // Crop the track caption and move the glass and its housing together.
  if(group==8.) {
    lens=max(1.30,uAspect);
    if(uCompactNav) {
      p.x=.318+(p.x-.426)*.49;
      vUV.x=.49+vUV.x*.49;
    }
  }
  if((group==6. || group==7.) && uWipe.x>0.) {
    // Rotate in the slanted plane of the glass, before applying seat height
    // and lateral head movement. The far edge is closer to the driver's eye.
    float w=-p.z*1.23;
    vec2 pivot=vec2(((group==6.?uMount.x:uMount.y)-.5)*ref,.34-uMount.z);
    vec2 arm=p.xy/w-pivot;
    arm.y/=uMount.w;
    float c=cos(uWipe.x),s=sin(uWipe.x);
    arm=mat2(c,s,-s,c)*arm;
    arm.y*=uMount.w;
    p.xy=(pivot+arm)*w;
    p*=1.-.44*arm.y;
  }
  if(group==3. || group==4.) {
    float anchor=(group==3.?-.782:.584)*(-p.z*.615)*ref;
    p.x=anchor+(p.x-anchor)*ref/max(group==3.?1.66:1.50,uAspect);
  }
  float seat=group==5. ? smoothstep(.425,.543,.34-p.y/(-p.z*1.23)) : (group==3.||group==4.?0.:1.);
  p+=uHead.xyz*(group==0.?1.:.56);
  p.xy+=vec2(-p.y,p.x)*uHead.w;
  vEye=p;
  float w=-p.z*.615;
  gl_Position=vec4(p.x/lens,p.y+(.32-2.*uOffset*seat)*w,-.97*w-.004,w);
}
