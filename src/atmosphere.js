// Coherent noise for the cloud strata and wind-driven river ripples.
export const noiseGLSL=`
  float random2(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise2(vec2 p){
    vec2 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(random2(i),random2(i+vec2(1.,0.)),u.x),
      mix(random2(i+vec2(0.,1.)),random2(i+1.),u.x),u.y);
  }
  float layers(vec2 p){
    return .52*noise2(p)+.26*noise2(p*2.08+7.8)+.14*noise2(p*4.14)+.08*noise2(p*8.31-3.);
  }
  const vec3 sunDir=vec3(.274,.194,-.942);
`;

export const sunsetGLSL=`
  ${noiseGLSL}
  vec3 sunset(vec3 d,float t){
    float up=max(0.,d.y);
    float light=max(0.,dot(d,sunDir));
    float glow=pow(light,12.);
    vec3 col=mix(vec3(.84,.25,.226),vec3(.21,.066,.255),smoothstep(.0,.29,up));
    col=mix(col,vec3(.043,.065,.268),smoothstep(.24,.61,up));
    col+=vec3(.74,.184,.044)*glow;
    // Project rays onto a high cloud layer, elongated along the prevailing wind.
    vec2 p=(d.xz*vec2(1.25,4.6))/(up+.055);
    p+=vec2(.024*t,.16*sin(p.x*.6));
    float field=layers(.73*p+vec2(2.,7.));
    float shadow=layers(.73*p+vec2(2.,7.24));
    float shape=smoothstep(.45,.65,field)*smoothstep(.015,.103,up);
    vec3 cloud=mix(vec3(.155,.071,.21),vec3(.056,.049,.153),smoothstep(.11,.5,up));
    cloud+=vec3(1.,.124,.036)*(1.-smoothstep(.37,.65,shadow))*(.45+glow);
    cloud+=vec3(.78,.119,.066)*max(0.,field-shadow)*2.;
    col=mix(col,cloud,shape*.92);
    col+=vec3(1.3,.5,.26)*pow(light,115.)+vec3(1.6,.94,.53)*pow(light,720.);
    col+=vec3(5.,4.,2.5)*smoothstep(.99958,.99981,light);
    return col;
  }
`;
