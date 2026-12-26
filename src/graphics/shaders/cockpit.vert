// All parts are in metres relative to the same driver. Only articulated
// controls and the gauge glyphs move within this frame.
attribute vec4 surface;
attribute float contact;
uniform float uDigitScale;
uniform float uModel;
uniform vec4 uDash;
uniform float uDraft;
uniform vec2 uPedals;
uniform vec3 uEye;
uniform vec4 uMirrorCenter[3];
uniform vec3 uMirrorNormal[3];
uniform mat4 uMirrorProject[3];
varying vec3 vMirror;
varying vec3 vEye;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
varying vec2 vFinish;

void main(){
  float group=floor(surface.w/32.);
  float kind=surface.w-group*32.;
  vec3 p=position;
  vec3 n=normal;
  vData=vec4(surface.rgb,kind);
  vFinish=vec2(contact,group);
  vUV=uv;
  vLocal=position;
  if(kind==18. || kind==19. || kind==23.) {
    int index=kind==19.?0:kind==18.?1:2;
    vec4 center=uMirrorCenter[index];
    vec3 axis=uMirrorNormal[index];
    vec3 delta=p-center.xyz;
    vec3 tangent=delta-axis*dot(delta,axis);
    vec3 ray=reflect(p-uEye,normalize(axis+center.w*tangent));
    vMirror=(uMirrorProject[index]*vec4(ray,0.)).xyw;
  }
  // Centre the speed, gear and nitro readouts as the digit count changes.
  if(kind>=5. && kind<=12.) {
    float value=kind<8. ? uDash.x : uDash.z;
    float divisor=kind==5.||kind==9. ? 100. : kind==6.||kind==10. ? 10. : 1.;
    if(kind!=8.) {
      float missing=value<10. ? 2. : value<100. ? 1. : 0.;
      p.x-=missing*(kind<8. ? .016 : .0085)*uDigitScale;
      if(divisor>1. && value<divisor) p.x=0.;
    }
    if(kind!=12.) {
      float digit=kind==8. ? (uDash.y<0.?10.:uDash.y) : mod(floor(value/divisor),10.);
      vUV.x=(digit+uv.x)/12.;
      vUV.y=.75+.25*uv.y;
    }
    vLocal=p;
  }
  if((kind>=9. && kind<=12.) || kind==14.)
    vData.rgb=mix(vData.rgb,vec3(1.05,1.5,.12),uDraft);
  if(kind==13.) vData.rgb*=(uv.x>uDash.w?.115:1.)*(.79+.29*uv.y);
  if(kind==14. && uv.x>uDash.z*.01) vData.rgb*=.13;
  // The SP's mechanical needle has a fixed pivot in the tachometer face.
  if(kind==27.) {
    vec2 pivot=uv*uDigitScale;
    float a=(.5-clamp(uDash.w,0.,1.))*2.832;
    float c=cos(a),s=sin(a);
    p.xy=pivot+mat2(c,s,-s,c)*(p.xy-pivot);
    vData.a=3.;
  }
  if(kind==21. || kind==22.) {
    bool idle=uv.x>(kind==21.?uPedals.x:uPedals.y);
    if(idle) vData.rgb=uModel==8.?vec3(.72,.70,.67):vec3(.26,.30,.39);
    vData.a=idle && uModel==8.?1.:3.;
  }
  if(group==15.) {
    // The H1's paired brake levers move about the pins on the handlebar.
    float side=sign(p.x);
    vec2 pin=vec2(side*uv.x,uv.y);
    float angle=side*.095*uPedals.x;
    float c=cos(angle),s=sin(angle);
    mat2 pull=mat2(c,s,-s,c);
    p.xz=pin+pull*(p.xz-pin);
    n.xz=pull*n.xz;
  }
  if(group==9. || group==10.) {
    float pressure=group==9.?uPedals.x:uPedals.y;
    float c=cos(.10*pressure),s=sin(.10*pressure);
    mat2 hinge=mat2(c,s,-s,c);
    p.yz=uv+hinge*(p.yz-uv);
    n.yz=hinge*n.yz;
  }
  if((group==6. || group==7.) && uWipe.x>0.) {
    bool passenger=group==7.;
    vec2 pivot=uSpindles[passenger?1:0].xy;
    float angle=bladeAngle(uWipe.x,passenger);
    float c=cos(angle),s=sin(angle);
    vec2 swept=pivot+mat2(c,-s,s,c)*(uv-pivot);
    p+=onGlass(swept).xyz-onGlass(uv).xyz;
  }
  vNormal=normalMatrix*n;
  vEye=(modelViewMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*vec4(vEye,1.);
}
