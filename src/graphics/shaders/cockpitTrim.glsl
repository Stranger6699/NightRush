// Shared by the dash, moving controls and shoulder view. Normals and light
// directions are in view space. All patterns stay in the part's local space.
uniform float uModel;
uniform float uTheme;
uniform float uStudio;
uniform float uTunnel;
uniform float uDanger;
uniform vec4 uWash;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uHorizon;
uniform vec3 uSceneSun;
uniform highp sampler2DShadow uSunDepth;
uniform mat4 uSunVP;
uniform vec2 uSunTexel;
uniform vec3 uGravity;
uniform vec3 uPaint;
uniform vec3 uLampColor;
uniform mat3 uViewToCabin;
uniform vec3 uEye;
uniform mat3 uCityFrame;
uniform samplerCube uCity;
uniform samplerCube uCityNext;
uniform float uCityMix;
uniform float uCabinLow;
uniform vec4 uCabinLights[4];
uniform vec4 uSill;
uniform vec4 uHeader;
uniform vec3 uThread;
uniform sampler2D uNoise;
uniform sampler2D uGrain;
uniform sampler2D uGlyphs;
varying vec3 vEye;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec2 vUV;
varying vec2 vFinish;

// The paired tows of a 2x2 carbon twill catch light in opposite directions.
// Fade to the mean fibre coverage before individual tows become sub-pixel.
float twill(vec2 p,vec3 n) {
  vec2 q=vec2(p.x+.61*p.y,p.y-.61*p.x)*241.;
  float detail=1.-smoothstep(.22,.61,max(fwidth(q.x),fwidth(q.y)));
  vec2 cell=fract(q)-.5;
  float warp=step(2.,mod(floor(q.x)+floor(q.y),4.));
  float roll=mix(cell.x,cell.y,warp);
  float thread=1.-3.7*roll*roll;
  float sheen=mix(.63+.31*n.x,1.18-.28*n.x,warp);
  return 1.+detail*(thread*sheen-.61)*.72;
}

// The crossed seams are sewn in panel space. Differentiate the height
// across the actual surface so the padding rolls into the stitches on
// doors, a tilted seat back and a curved glovebox without separate meshes.
float quilt(vec2 uv,inout vec3 n) {
  vec2 p=uv/vec2(.044,.060);
  vec2 cell=vec2(p.x+p.y,p.x-p.y);
  vec2 distanceToSeam=abs(fract(cell+.5)-.5);
  float d=min(distanceToSeam.x,distanceToSeam.y);
  float across=max(fwidth(cell.x),fwidth(cell.y));
  float fade=1.-smoothstep(.13,.52,across);
  float height=.00175*smoothstep(.0,.245,d)+.002*distanceToSeam.x*distanceToSeam.y;
  vec3 dx=dFdx(vEye),dy=dFdy(vEye);
  vec3 u=cross(dy,n),v=cross(n,dx);
  float area=dot(dx,u);
  vec3 tilt=(u*dFdx(height)+v*dFdy(height))*sign(area)/max(1.e-10,abs(area));
  n=normalize(n-fade*clamp(tilt,vec3(-.4),vec3(.4)));
  float press=1.-smoothstep(.012,.132,d);
  float f=max(.005,across*.5);
  float seam=1.-smoothstep(.011-f,.011+f,d);
  float run=8.*(distanceToSeam.x<distanceToSeam.y?cell.y:cell.x);
  float thread=mix(1.-smoothstep(.29,.38,abs(fract(run)-.5)),.66,smoothstep(.027,.095,across));
  return 1.+fade*(.045-.39*press+.34*thread*seam);
}

float webbing(vec2 uv) {
  vec2 loom=uv*vec2(576.,704.);
  float fade=1.-smoothstep(.27,.76,max(fwidth(loom.x),fwidth(loom.y)));
  return 1.+fade*(.20*cos(6.283*loom.x)+.13*cos(6.283*loom.y+3.142*floor(loom.x)));
}

// Staggered holes in the stamped speaker covers. Beyond the scale at
// which individual holes resolve, use the open area of the whole sheet.
float speakerMesh(vec2 p) {
  vec2 q=p*vec2(314.,362.);
  float px=clamp(max(fwidth(q.x),fwidth(q.y)),.01,1.);
  float r=length(fract(q+vec2(.5*floor(q.y),0.))-.5);
  float hole=1.-smoothstep(.354-.38*px,.354+.38*px,r);
  return 1.-mix(.93*hole,.37,smoothstep(.35,.78,px));
}

// A rolled lip on the sunlit side of each perforation. Average both the
// hole and the lip over a pixel so they do not crawl as the wheel rotates.
vec2 punches(vec2 coord) {
  vec2 q=coord*vec2(242.,267.);
  float px=max(fwidth(q.x),fwidth(q.y));
  vec2 cell=fract(q+vec2(.5*floor(q.y),0.))-.5;
  float r=length(cell);
  float aa=clamp(.45*px,.024,.26);
  float core=1.-smoothstep(.157-aa,.157+aa,r);
  float lip=(1.-smoothstep(.035,.078+aa,abs(r-.193)))*cell.y;
  return mix(vec2(core,lip),vec2(.078,0.),smoothstep(.32,.74,px));
}

// Reflections are constrained to the windscreen, side windows and rear
// glass. p and ray are relative to the nominal driver, even on a
// shoulder check. Rougher finishes see a softer version of each opening.
float glazing(vec3 p,vec3 ray,float rough) {
  if(uModel==8.) return 1.;
  float softness=.023+.21*rough;
  vec2 signXZ=step(vec2(0.),ray.xz);
  vec2 limits=mix(vec2(uSill.x,uHeader.x),vec2(uSill.y,uHeader.w),signXZ);
  vec2 distance=(limits-p.xz)*(2.*signXZ-1.)/max(abs(ray.xz),vec2(.001));
  float t=clamp(min(distance.x,distance.y),0.,3.);
  float open=smoothstep(-softness,softness,p.y+t*ray.y-uSill.z);
  if(uModel>=6. || ray.y<=.0) return open;
  // Project the headliner onto the trim along this ray. The brow casts
  // its own soft shadow, well behind the foot of the raked windscreen.
  vec2 hit=p.xz+ray.xz*max(0.,uSill.w-p.y)/max(.001,ray.y);
  vec2 delta=min(hit-vec2(uSill.x+.164,uHeader.y),vec2(uSill.y-.164,uHeader.z)-hit);
  return open*(1.-smoothstep(-softness,softness,min(delta.x,delta.y)));
}

// Bridge structures and city canopies already cast into this depth map
// for the bonnet. Only admit the direct component through illuminated panes.
float sunlightAtPane(vec3 ray,vec3 p) {
  float open=glazing(p,ray,.29);
  if(uSunTexel.x==0. || uGravity.y>-.81) return open;
  vec3 world=cameraPosition+vEye*mat3(viewMatrix);
  vec3 uv=(uSunVP*vec4(world,1.)).xyz*.5+.5;
  uv.z-=.000071;
  vec2 offset=.68*uSunTexel;
  return open*.5*(texture(uSunDepth,uv+vec3(offset,0.))+texture(uSunDepth,uv-vec3(offset,0.)));
}

vec3 reflections(vec3 ray,float rough) {
  vec3 world=ray*mat3(viewMatrix)*uCityFrame;
  // The starting probe is 256 px, local captures are 64 or 96 px.
  float lod=log2(float(textureSize(uCity,0).x))-5.8+4.8*rough;
  vec3 rgb=textureLod(uCity,world,lod).rgb;
  if(uCityMix>0.){
    lod=log2(float(textureSize(uCityNext,0).x))-5.8+4.8*rough;
    rgb=mix(rgb,textureLod(uCityNext,world,lod).rgb,uCityMix);
  }
  return min(rgb,vec3(1.7));
}

vec3 trim(float kind,vec3 paint) {
  vec3 eye=normalize(-vEye), n=normalize(vNormal+vec3(0.,0.,1.e-7));
  if(dot(n,eye)<0.) n=-n;
  float day=float(uTheme==1. || uTheme==3.)*(1.-uTunnel);
  vec3 p=uViewToCabin*vEye+uEye;
  float side=smoothstep(.10,.58,abs(p.x));
  float height=smoothstep(-.87,-.21,p.y);
  float exposure=(.84+.158*day-.19*uTunnel+.032*uWash.w)*(.45+.55*height);
  if(uStudio>.5) exposure=(uModel==8.?.87:1.074)*(.68+.32*height);
  if(uDanger>.5) exposure*=.52;
  if(kind==28.) return paint*vec3(.34,.355,.38)*exposure;

  float group=floor(vFinish.y+.5);
  bool wrapped=group==14. || group==11. || group==12.;
  vec2 coord=wrapped?vUV:vLocal.xy+vLocal.z*vec2(-.83,.74);
  if(group==13.) coord=vec2(vLocal.x,vLocal.y+.32*vLocal.z);
  bool metal=kind==1.;
  vec4 detail=vec4(0.);
  // The dashboard and door rolls turn through all three axes. A single
  // planar projection would stretch the hide along their curved returns.
  if(!wrapped && !metal && group!=13. && (kind==15. || kind==24. || kind==30.)){
    vec3 d=cross(dFdx(vLocal),dFdy(vLocal));
    vec3 w=abs(d)/max(1.e-14,max(abs(d.x),max(abs(d.y),abs(d.z))));
    w*=w;
    w*=w;
    w/=max(.001,w.x+w.y+w.z);
    coord=w.x>w.y && w.x>w.z?vLocal.zy:w.y>w.z?vLocal.xz:vLocal.xy;
    if(uCabinLow<.5){
      detail=w.x*texture2D(uGrain,vLocal.zy/.176,-.28)
            +w.y*texture2D(uGrain,vLocal.xz/.176,-.28)
            +w.z*texture2D(uGrain,vLocal.xy/.176,-.28)-.5;
    } else detail=texture2D(uGrain,coord/.176,-.28)-.5;
  } else if(kind!=25. && kind!=31.) detail=texture2D(uGrain,coord/.176,-.28)-.5;
  float rough=.60, specular=.094, bump=.12;
  float grain=.17*detail.a+.11*detail.b;
  float facing=max(0.,dot(n,eye));
  float edge=1.-facing;
  bool chrome=group==3. && uModel==6. && (metal || kind==31.);
  if(kind==25.){
    // The door sill and outboard mirror shells are exposed bodywork.
    paint=uPaint*.75;
    rough=.19;
    specular=.38;
    grain=0.;
    bump=0.;
  } else if(metal){
    // The brush direction is explicit on long pulls and spokes. Cast
    // hardware has short, finer tool marks with no long projected stripes.
    vec2 tool=wrapped?vec2(.126,3.31):vec2(.46,2.42);
    float brush=texture2D(uNoise,coord*tool,-.25).b-.5;
    rough=.255+.044*brush;
    specular=.84+.071*brush;
    grain=(wrapped?.21:.11)*brush+.06*detail.a;
    bump=.022;
    paint*=wrapped?.79:.73;
    if(group==12.){
      float screen=speakerMesh(coord);
      paint*=screen;
      specular*=screen*.51;
    }
  } else if(kind==2.){
    paint*=twill(coord,n);
    rough=.32;
    specular=.17;
    bump=.024;
  } else if(kind==15. || kind==24.){
    // Pebbled hide and perforated grips. The grip's developed coordinates
    // follow the wheel arc, not a flat projection through its cross-section.
    if(group==11.) paint*=quilt(coord,n);
    rough=.478+.14*detail.a;
    specular=.181+.066*detail.b;
    bump=.287;
    grain=detail.b*.31+detail.a*.15;
    if(kind==24.){
      vec2 hole=punches(coord);
      paint*=1.-.83*hole.x+hole.y*.77;
      specular*=1.-hole.x;
    }
  } else if(kind==29.){
    specular=.056;
    rough=.68;
    paint*=.69;
    bump=.09;
  } else if(kind==30.){
    // Soft suede scatters at grazing angles, webbing has a ribbed selvage.
    specular=.071;
    rough=.81;
    bump=.14;
    grain=.44*detail.a+.14*detail.b;
    paint*=.85+.41*edge;
    if(group==12.) paint*=webbing(coord);
  } else if(kind==31.){
    specular=.42;
    rough=.12;
    bump=0.;
    grain=0.;
  }

  // The thread sits directly in the restraint's curved upholstery. Sample
  // only the letter cell, keeping the whole cabin in the opaque depth pass.
  if(group==13.){
    vec2 uv=vec2(.5,.56445)+(clamp(vUV,0.,1.)-.5)*vec2(.172,.104);
    float stitch=texture2D(uGlyphs,uv,-.37).a;
    float edge=max(abs(vUV.x-.5),abs(vUV.y-.5));
    stitch*=1.-smoothstep(.48,.50,edge);
    paint=mix(paint,uThread*(1.33+.32*detail.a)*vFinish.x,stitch);
    specular=mix(specular,.082,stitch);
  }
  n=normalize(n+bump*vec3(detail.rg,detail.a*.64));
  vec3 r=reflect(-eye,n);
  vec3 ray=uViewToCabin*r;
  vec3 axis=uViewToCabin*n;
  float top=clamp(.51+.49*axis.y,0.,1.);
  float sky=glazing(p,ray,rough);
  vec3 key=mix(vec3(.88,.93,1.),vec3(1.,.938,.865),day);
  if(uStudio>.5) key=vec3(.985,.989,1.);
  vec3 rim=mix(uPrimary,uSecondary,smoothstep(-.56,.94,p.x));
  vec3 sun=mat3(viewMatrix)*uSceneSun;
  float incident=day>0.?day*sunlightAtPane(uViewToCabin*sun,p):0.;
  float sunlight=incident*max(0.,dot(n,sun));
  float power=mix(161.,7.,sqrt(rough));
  float driver=clamp(.9-.65*p.x,.22,1.);
  float window=max(0.,dot(axis,vec3(-.781,.591,.198)))*driver;
  float overhead=uModel>=6.?1.:smoothstep(.0,.48,uHeader.y-p.z);
  float spill=mix(.72,1.,max(overhead,window));
  vec3 diffuse=key*(.215+.655*top+.079*side+.25*window)*spill+uHorizon*sunlight*.21;
  // Soft shadow beneath the hooded instruments and over the pedal box.
  // Exposed mirror arms have an unobstructed view of the sky.
  if(uModel!=8. && group!=3.) {
    float brow=smoothstep(.24,.51,-p.y)*smoothstep(.51,.75,-p.z);
    diffuse*=1.-.24*brow;
  }
  // A broad lobe from the windscreen and edge reflections from the side
  // windows trace the machined rolls. Painted recesses receive no clear coat.
  float front=pow(max(0.,dot(ray,vec3(-.117,.647,-.753))),power*.26);
  float shoulder=pow(max(0.,dot(abs(ray),vec3(.882,.424,.206))),power*.62);
  float ribbon=smoothstep(.08,.22,ray.y)*(1.-smoothstep(.24,.56,ray.y));
  float fresnel=edge*edge;
  float sideLobe=pow(max(0.,dot(ray,vec3(-.807,.552,-.209))),.104*power)*driver;
  vec3 spec=key*(.72*front+.59*shoulder+.17*ribbon+.048*top*top+.41*sideLobe);
  if(kind==15. || kind==24. || kind==30.){
    // The long driver's window is a broad light source, strongest on the
    // near bolster and left shoulder of the rim. Retain the broken grain.
    float rail=smoothstep(.18,.88,-ray.x)*smoothstep(-.51,.22,ray.y)
      *(1.-smoothstep(.29,.88,ray.y));
    float glaze=front+.75*sideLobe+1.07*rail;
    spec+=key*driver*glaze*(.41+.52*fresnel)*(1.04+1.13*detail.b);
    spec*=mix(.77,1.,sky);
  }
  spec+=rim*fresnel*.17+incident*uHorizon*pow(max(0.,dot(sun,r)),power*1.85);
  spec+=key*sky*(.12+.51*fresnel);
  if(uCabinLow<.5 || metal || kind==25. || kind==31.){
    vec3 env=reflections(r,chrome?.117:rough);
    spec+=env*(.08+.52*sky+.11*fresnel);
    diffuse+=env*.102*sky;
    if(chrome){
      // The open SP's polished mirror stem sees dark road beneath the
      // horizon and a narrow glint along its rolled shoulder.
      float upper=smoothstep(-.15,.37,ray.y);
      float streak=1.-smoothstep(.006,.064,abs(ray.y-.46-.23*ray.x));
      paint*=metal?.356:.68;
      specular=metal?.79:.49;
      spec=.46*spec+key*(.021+.066*upper+.54*streak)+env*(.06+.65*upper);
    }
  }
  if(uCabinLow<.5){
    // The four closest poles or tunnel tubes are weighted on the CPU once
    // per frame. Their glints track the vehicle and fade as it passes.
    vec3 tube=mix(uTheme==0.?uSecondary:uPrimary,vec3(.82,.91,1.),.5);
    for(int i=0;i<4;i++){
      vec4 src=uCabinLights[i];
      vec3 tint=src.w<0.?tube:uLampColor*(1.-.75*day);
      float strength=abs(src.w)*max(0.,dot(n,src.xyz));
      float glint=pow(max(0.,dot(r,src.xyz)),power);
      diffuse+=tint*(strength*.069);
      spec+=tint*(strength*glint*.94);
    }
  }
  if(metal) spec*=mix(vec3(1.),paint/max(.01,max(paint.r,max(paint.g,paint.b))),.59);
  // Diffuse the strongest reflections of the showroom softbox on the
  // rolled leather. Preserve the hide colour through each raised rib.
  if(uStudio>.5 && (kind==15. || kind==24.)) {
    float shine=specular*max(spec.r,max(spec.g,spec.b));
    specular/=1.+max(0.,shine-.094)*3.2;
  }
  // A matt dash pad suppresses bright sky reflections on the windscreen.
  if((group==1. || group==5.) && (kind==15. || kind==30.)) {
    specular*=.84-.29*day;
    diffuse*=1.-day*.115;
  }
  float cover=vFinish.x;
  vec3 color=paint*diffuse*(1.+grain)+spec*specular*cover;
  color+=rim*(.003+.007*top+.008*fresnel+.006*uWash.w)*(1.-.59*uTunnel)*cover;
  color+=uWash.rgb*(.007+.048*fresnel+.028*top)*(.24+.76*side);
  color*=exposure;
  // Roll off near-white daylight on nickel and chrome without clipping
  // the coloured bands reflected in the mirror arms or polished spokes.
  if(metal || kind==31. || kind==25.) {
    float peak=max(color.r,max(color.g,color.b));
    float excess=max(0.,peak-.57);
    color*=1.-(excess/(excess+.46))*(excess/max(.57,peak));
  }
  return color;
}
