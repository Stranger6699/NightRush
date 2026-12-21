varying vec4 vSnow;
varying vec3 vStreak;
void main(){
  vec2 q=(gl_PointCoord-.5)*vec2(2.,-2.);
  float along=dot(q,vStreak.xy);
  float across=dot(q,vec2(-vStreak.y,vStreak.x));
  float cap=max(0.,abs(along)-1.+1./vStreak.z);
  float distanceToCore=length(vec2(across,cap))*vStreak.z;
  float alpha=(1.-smoothstep(.0,1.,distanceToCore))*(.83+.17*along);
  gl_FragColor=vec4(vSnow.rgb,vSnow.a*alpha);
}
