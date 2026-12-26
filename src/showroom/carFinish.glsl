// Exhibition paint masks, wheel lettering, grille weave and machined details.
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec4 vData;
varying vec2 vUV;
uniform sampler2D uDesign;
uniform vec3 uPaint;
uniform vec3 uWheels;
uniform vec3 uGlow;
uniform float uModel;
uniform float uDecals;

float stripe(float v,float center,float radius) {
  float aa=max(.0005,fwidth(v)*.54);
  return 1.-smoothstep(radius-aa,radius+aa,abs(v-center));
}

vec3 livery(vec3 c,vec3 p,float up,bool deck,bool flank) {
  float dark=step(.552,dot(c,vec3(.285,.617,.098)));
  vec3 vinyl=mix(vec3(.98,.98,.99),vec3(.044,.046,.057),dark);
  float x=abs(p.x);
  if(uModel==8.) {
    // A number panel on each intake. Keep the graphic clear of the
    // saddle and the gaps between the two pairs of lift pods.
    if(x>.388 && p.z<-.51 && p.z>-1.33) {
      vec2 uv=vec2(.5-(p.z+.929)*sign(p.x)/.68,(p.y-.547-.025*(p.z+.929))/.194);
      if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {
        vec4 mark=texture2D(uDesign,uv*vec2(1.,.62));
        c=mix(c,mark.rgb*1.22,mark.a);
      }
    }
    if(p.z>.61 && p.z<1.45 && x>.28) {
      float sweep=p.z+.52*p.y;
      c=mix(c,vinyl,max(stripe(sweep,1.405,.05),stripe(sweep,1.515,.017)));
    }
  }
  // Project the numbers into the door opening of each model. In particular
  // the VX door dives inwards well ahead of the side intake.
  else if(x>.745 && p.y<.963 && p.y>.13) {
    vec3 door=uModel==1.?vec3(-.359,.859,.349):uModel==2.?vec3(.024,1.119,.417):
              uModel==3.?vec3(-.132,1.16,.421):uModel==4.?vec3(.041,1.142,.407):
              uModel==5.?vec3(-.346,.837,.372):uModel==6.?vec3(-.055,1.068,.366):
              uModel==7.?vec3(-.326,.793,.369):vec3(-.131,1.131,.394);
    vec2 uv=vec2(-(p.z-door.x)*sign(p.x)/door.y+.5,(p.y-door.z)/(.285*door.y));
    if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {
      vec4 logo=texture2D(uDesign,uv*vec2(1.,.62));
      // The original designs are paint masks. The rally, muscle and
      // endurance panels use printed ink with its own light and dark areas.
      vec3 printColor=uModel>2.5 ? logo.rgb*1.29 : mix(c*.92,vinyl*1.32,logo.r);
      c=mix(c,printColor,logo.a);
    }
    float belt=p.y-.013*clamp(p.z,-.963,.993);
    float tape=max(stripe(belt,.241,.024),stripe(belt,.282,.006));
    // On the wide noses terminate the tape on the sill, before it could
    // wrap onto part of an intake or the vertical return of a bumper.
    if(uModel!=0. && uModel!=1. && uModel!=2.) tape*=1.-smoothstep(.95,1.06,abs(p.z));
    if(uModel==1. || uModel==2.) {
      float stop=uModel==1.?.86:.786;
      float edge=max(.001,fwidth(x)*.65);
      tape*=smoothstep(stop-edge,stop+edge,x);
    }
    if(uModel==3. || uModel==4. || uModel==5. || uModel==7.) tape=0.;
    float slash=p.z+(uModel==1.||uModel==5.||uModel==7.?.455*p.y+.023:.655*p.y);
    float accents=max(stripe(slash,1.368,.051),stripe(slash,1.477,.017));
    // Stop the two stripes on the outer shoulder, clear of the
    // curved window frame, the hardware and the rear aero fittings.
    float top=uModel==1.?.853:uModel==5.?.885:uModel==6.?.787:
              uModel==7.?.872:uModel==0.?.874:.921;
    float aa=max(.0006,fwidth(p.y)*.59);
    accents*=1.-smoothstep(top-aa,top+aa,p.y);
    if(!deck && !flank)accents=0.;
    c=mix(c,vinyl,max(tape,accents));
  }
  // Test against the car's contact plane even on a wall or an inverted road.
  if(uDecals>1.5 && (deck || up>.46)) {
    if(uModel==8.) {
      if(p.y>.64) c=mix(c,vinyl,max(stripe(x,.055,.037),stripe(x,.111,.006)));
    } else if(p.y>.39 && (uModel<2.5 || p.z<1.7 || p.y>.74)
              && (uModel!=7. || p.z<0. || p.z>1.59)) {
      // Stop at the stamped leading edge, including on a nose that is
      // almost horizontal. Leave the bumper and recessed ducts unwrapped.
      float wrap=max(stripe(x,.096,.072),stripe(x,.193,.009));
      if(deck && vUV.y<0.) {
        float aa=max(.0005,.5*fwidth(vUV.y));
        wrap*=1.-smoothstep(-aa,aa,vUV.y+1.);
      } else if(!deck && p.z<0. && p.y<.78) wrap=0.;
      c=mix(c,vinyl,wrap);
    }
  }
  return c;
}

vec3 plate(float type) {
  vec2 uv=vec2((type==9.?0.:.5)+vUV.x*.5,.634+vUV.y*.366);
  vec4 mask=texture2D(uDesign,uv);
  if(type==10. && mask.a<.24) discard;
  return mix(vec3(.035,.031,.06),mask.rgb,mask.a);
}

vec3 brakeDisc(vec3 c,vec3 envLight,float sky) {
  // The braking track is brighter than the oxidised shoulders. Concentric
  // lathe marks and a broad brushed reflection stay centred on the axle.
  float rings=length(vLocal.yz)*278.;
  float polish=sin(2.*PI*rings)*(1.-smoothstep(.13,.48,fwidth(rings)));
  float track=smoothstep(.0,.083,min(vUV.y,1.-vUV.y));
  float sheen=.5+.5*cos(2.*atan(vLocal.z,vLocal.y)+.47);
  return c*(.289+.156*sky+.094*track+.057*polish+.089*sheen)+.16*envLight;
}

vec3 tyre(vec3 c,float type,float sky) {
  if(type==14.) {
    // U measures shoulder blocks. The running surface and its channels
    // are actual geometry. Use the same pitch for the finer rubber cuts.
    float t=abs(vUV.y-.5);
    bool gravel=uModel==3.;
    float pitch=vUV.x+(gravel?2.1:1.73)*t+.5*step(.5,vUV.y);
    float band=max(.006,.52*fwidth(pitch));
    float w=gravel?.115:.058;
    float notch=1.-smoothstep(w-band,w+band,abs(fract(pitch)-.5));
    notch*=smoothstep(gravel?.025:.14,gravel?.16:.27,t)*(1.-smoothstep(.43,.5,t));
    float sipe=1.-smoothstep(.029-band,.029+band,abs(fract(pitch-3.4*t)-.5));
    sipe*=smoothstep(.024,.06,t)*(1.-smoothstep(.145,.21,t));
    float cut=1.-smoothstep(.026-band,.026+band,abs(fract(pitch+.5)-.5));
    cut*=smoothstep(.23,.31,t)*(1.-smoothstep(.398,.472,t));
    float blocks=max(notch,.68*max(cut,sipe))*(1.-smoothstep(.12,.55,band));
    float wear=smoothstep(.31,.41,t)*(1.-smoothstep(.429,.492,t));
    c*=1.+.154*wear-.82*blocks;
  } else if(type==15.) {
    // Mirroring the wheels changes the winding of the moulded lettering.
    vec2 dx=dFdx(vUV), dy=dFdy(vUV);
    float arc=fract(vUV.x*2.+.5)-.5;
    float along=arc*sign(dx.y*dy.x-dx.x*dy.y);
    vec2 uv=vec2(.75+clamp(1.66*along,-.24,.24),.818+(.5-vUV.y)*.233);
    float logo=texture2D(uDesign,uv).a*(1.-smoothstep(.124,.146,abs(arc)));
    float aa=max(fwidth(vUV.y),.012);
    float rib=abs(abs(vUV.y-.5)-.376);
    float bead=(1.-smoothstep(.006,aa+.009,rib))*min(1.,.045/aa);
    // Fine mould striations between the badges. The relieved sidewall
    // also catches a glancing highlight along both protective rings.
    float angle=vUV.x*288.+vUV.y*.52;
    float hatch=cos(2.*PI*angle)*(1.-smoothstep(.12,.48,fwidth(angle)));
    hatch*=smoothstep(.16,.20,abs(arc))*(1.-smoothstep(.21,.29,abs(vUV.y-.5)));
    c*=.87+.19*sin(PI*vUV.y)+.1*hatch;
    if(uModel==3.) {
      float pitch=38.*vUV.x+1.55;
      float block=.5+.5*cos(2.*PI*pitch);
      c*=1.+(.56*block-.21)*(1.-smoothstep(.1,.24,vUV.y))*(1.-smoothstep(.23,.69,fwidth(pitch)));
    }
    c+=vec3(.074,.076,.079)*logo*(.61+.42*sky)*(1.-smoothstep(.12,.29,aa))+.049*bead;
  }
  // A fine rubber grain follows the tyre round the contact patch. Filter
  // it out below pixel scale instead of adding noise in screen space.
  vec2 p=vec2(vUV.x*(type==14.?30.:960.),vUV.y*(type==14.?110.:24.));
  float grain=fract(52.982*fract(dot(floor(p),vec2(.06711,.00584))))-.5;
  return c*(1.+.184*grain*(1.-smoothstep(.45,1.7,max(fwidth(p.x),fwidth(p.y)))));
}

vec3 honeycomb(float type,vec3 c,vec3 envLight) {
  vec2 pos=type==13.?vLocal.xy:type==20.?vLocal.zy:vLocal.xz;
  // Perforated speaker covers are finer than the honeycomb in a duct.
  vec2 cell=pos*(type==12.?224.:type==21.?64.:51.);
  float aa=max(.012,.43*max(fwidth(cell.x),fwidth(cell.y)));
  // Two interlocking triangular lattices, with the bevel catching
  // light on the lower inside edge of each cell.
  vec2 stepSize=vec2(1.,1.732051);
  vec2 a=mod(cell,stepSize)-.5*stepSize;
  vec2 b=mod(cell+.5*stepSize,stepSize)-.5*stepSize;
  vec2 q=dot(a,a)<dot(b,b)?a:b;
  if(type==12.) {
    float radius=length(q);
    float opening=1.-smoothstep(.278-aa,.278+aa,radius);
    float edge=1.-smoothstep(.004,.05+aa,abs(radius-.31));
    vec3 grille=c*.636+min(envLight,vec3(1.))*.038+.014;
    vec3 surface=mix(grille,c*.067,opening)+edge*(.025-.077*q.y);
    return mix(surface,c*.47+.011,smoothstep(.135,.495,aa));
  }
  float d=max(dot(abs(q),vec2(.5,.8660254)),abs(q.x));
  float open=1.-smoothstep(.404-aa,.404+aa,d);
  float bevel=(1.-smoothstep(.0,.051+aa,abs(d-.412)))*min(1.,.072/aa);
  vec3 frame=c*.69+min(envLight,vec3(1.))*.093+.018;
  vec3 mesh=mix(frame,c*.087,open)+bevel*(.053-.127*q.y);
  return mix(mesh,c*.31+.013,smoothstep(.125,.51,aa));
}

float twill(vec3 p) {
  vec2 uv=vec2(p.x+.62*p.y,p.z-.82*p.y)*237.;
  vec2 w=fwidth(uv);
  vec2 f=fract(uv);
  float over=step(2.,mod(floor(uv.x)-floor(uv.y),4.));
  float strand=mix(f.x,f.y,over);
  float thread=.85*over+.28*sin(PI*strand)+.07*cos(8.*PI*strand)*(1.-smoothstep(.04,.18,length(w)));
  return mix(thread,.58,smoothstep(.24,.98,max(w.x,w.y)));
}
