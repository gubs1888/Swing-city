import * as THREE from 'three';

// A diffuse tile and a matching data tile share exactly the same window
// openings. The latter stores warm light, cool light and glazing in RGB.
export function surface(size=1024){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  return canvas.getContext('2d');
}

export function tile(ctx,color=true){
  const map=new THREE.CanvasTexture(ctx.canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  if(color)map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

export function rect(ctx,color,x,y,w,h){
  ctx.fillStyle=color;
  ctx.fillRect(x,y,w,h);
}

export function textureGrain(ctx,strength){
  const {width,height}=ctx.canvas;
  const pixels=ctx.getImageData(0,0,width,height);
  const data=pixels.data;
  let seed=13;
  for(let i=0;i<data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const delta=(seed/4294967296-.5)*strength;
    data[i]+=delta;data[i+1]+=delta;data[i+2]+=delta;
  }
  ctx.putImageData(pixels,0,0);
}

function facadeTile(style,random){
  const wall=surface(),rooms=surface();
  const glass=style===1,brick=style===2,deco=style===3;
  rect(wall,glass?'#334665':brick?'#734d49':'#c4b5ac',0,0,1024,1024);
  rect(rooms,'black',0,0,1024,1024);
  if(brick){
    for(let row=0;row<256;row++)for(let x=-(row%2)*7;x<1024;x+=14){
      rect(wall,'rgba(232,143,96,'+(.22+random(x,row)*.48)+')',x,row*4,13.4,3.45);
    }
  }
  const cols=glass?16:12, rows=8, w=1024/cols, h=1024/rows;
  for(let floor=0;floor<rows;floor++){
    const y=floor*h;
    const busy=random(style,floor,32);
    const groupTone=random(style,floor,72);
    for(let i=0;i<cols;i++){
      const x=i*w;
      const roll=n=>random(i+style*33,floor,n);
      const active=roll(51)<(glass ? .075+.28*busy : .19);
      const cool=glass?groupTone>.48:roll(63)>.65;
      const inset=glass?2:brick?17:deco?13:11;
      const top=y+(glass?7:brick?21:16);
      const left=x+inset,pw=w-2*inset,ph=glass?96:brick?78:89;
      if(!glass){
        rect(wall,'#130f2226',x,y,w,2);
        rect(wall,'#34223b66',left-4,top-5,pw+8,ph+12);
        rect(wall,'#140e1bbb',left-1,top-1,pw+2,ph+5);
        rect(wall,'#f7e6d080',left-5,top+ph+3,pw+10,3);
        rect(wall,'#2b1b2b80',left-5,top+ph+6,pw+10,5);
        if(!brick){
          rect(wall,'#483d4788',x+3,y,3,h);
          rect(wall,'#fff2d6aa',x+7,y,2,h);
          if(deco)rect(wall,'#ffeecc88',x-6,y,6,h);
        }
      }else{
        rect(wall,'#0b1b32',x,y,w,7);
        rect(wall,'#788da0',x,y+7,w,2);
        rect(wall,'#102039',x,y,2,h);
        rect(wall,'#9093a1',x+2,y,1,h);
        rect(wall,'#132136',x,y+104,w,4);
      }
      const sky=wall.createLinearGradient(0,top,0,top+ph);
      sky.addColorStop(0,'#13182a');sky.addColorStop(.28,glass?'#405170':'#344465');
      sky.addColorStop(1,roll(6)>.5?'#242031':'#172139');
      rect(wall,sky,left,top,pw,ph);
      const power=active?70+roll(5)*176:0;
      const light=(level,reflect=180)=>{
        const r=Math.round(power*level);
        return 'rgb('+(cool?0:r)+','+(cool?r:0)+','+reflect+')';
      };
      const blind=roll(9)*ph*.67;
      rect(rooms,light(.63,216),left,top,pw,ph);
      rect(rooms,light(1,144),left+3,top+blind+3,pw-6,5);
      rect(rooms,light(.23,120),left,top,pw,blind);
      rect(wall,'#73738444',left,top,pw,blind);
      for(let j=0;j<blind;j+=4)rect(wall,'#13132144',left,top+j,pw,1);
      // Partitions and interior silhouettes break the repetition of lit panes.
      for(let j=0;j<4;j++){
        const sy=ph*roll(j+17)*.31;
        rect(rooms,light(.09,165),left+j*pw/4,top+ph-sy,pw/4,sy);
      }
      for(const ctx of [wall,rooms]){
        const frame=ctx===rooms?'black':'#11192e';
        rect(ctx,frame,left,top+ph*.36,pw,2);
        rect(ctx,frame,left+pw*.5-1,top,2,ph);
        if(glass)rect(ctx,frame,left,top+ph*.78,pw,2);
      }
    }
    if(!brick&&!glass){
      rect(wall,'#fff4e1',0,y+111,1024,2);
      rect(wall,'#5e5261',0,y+115,1024,6);
    }
  }
  textureGrain(wall,22);
  return {wall:tile(wall),rooms:tile(rooms,false),cols,rows};
}

// A panorama for reflections in vertical panes. Its projection changes with
// the player's viewing direction and the height of the glass above the road.
function cityReflection(random){
  const ctx=surface(512);
  const sky=ctx.createLinearGradient(0,0,0,512);
  sky.addColorStop(0,'#365298');sky.addColorStop(.28,'#c286a5');
  sky.addColorStop(.4,'#ffbf91');sky.addColorStop(1,'#131935');
  rect(ctx,sky,0,0,512,512);
  for(let j=0;j<2;j++){
    for(let x=0;x<512;){
      const w=14+Math.floor(random(x,j,67)*36);
      const y=94+Math.floor(random(x,j,53)*164)+j*94;
      rect(ctx,j?'#202744':'#484667',x,y,w,512-y);
      rect(ctx,j?'#744e62':'#b67875',x,y,w*.22,512-y);
      for(let v=y+4;v<512;v+=7){
        for(let u=x+2;u<x+w-2;u+=5){
          const light=random(u,v,97);
          rect(ctx,light>.89?'#e09c75':light>.7?'#768ecc':'#231f40',u,v,3,4);
        }
      }
      x+=w;
    }
  }
  return tile(ctx);
}

export function createFacades(random,night){
  const panorama=cityReflection(random);
  const surfaces=[0,1,2,3].map(style=>facadeTile(style,random));
  function material(style,far){
    const {wall,rooms}=surfaces[style];
    const mat=new THREE.MeshLambertMaterial({map:wall,vertexColors:!far});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{
        cityLight:{value:rooms},cityNight:night,cityView:{value:panorama}
      });
      shader.vertexShader='varying vec3 cityPoint; varying vec3 cityNormal;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',`
          #include <project_vertex>
          cityNormal=normal;
          #ifdef USE_INSTANCING
            cityPoint=(instanceMatrix*vec4(position,1.)).xyz;
            vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
            vMapUv=uv*vec2(mix(size.x,size.z,abs(normal.x))/28.,size.y/29.);
          #else
            cityPoint=position;
          #endif`);
      shader.fragmentShader=`uniform sampler2D cityView,cityLight;
        uniform float cityNight;
        varying vec3 cityPoint,cityNormal;
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 room=texture2D(cityLight,vMapUv).rgb;
          // Reflected sunset along sun-facing panels and a cooler street canyon.
          float facing=max(0.,dot(cityNormal,normalize(vec3(.68,.32,-.68))));
          float exposure=smoothstep(0.,135.,cityPoint.y);
          float skyAccess=.28+.72*exposure;
          vec3 warm=vec3(1.65,.66,.24),cool=vec3(.34,.69,1.22);
          // Share the tile between towers, with each stack of offices on
          // a different light schedule. The change falls between floors.
          vec2 bay=floor(vMapUv*vec2(4.,8.));
          float address=dot(cityNormal,cityPoint);
          float tenant=fract(sin(dot(bay,vec2(41.23,9.91))+address)*473.8);
          vec3 lit=(warm*room.r+cool*room.g)*mix(.86,1.51,cityNight);
          lit*=mix(.19,1.4,smoothstep(.05,.59,tenant));
          #ifdef USE_INSTANCING
            outgoingLight+=lit*.82;
            if(abs(cityNormal.y)>.5) outgoingLight=vec3(.085,.075,.112)*(1.-.78*cityNight);
          #else
            vec3 ray=reflect(normalize(cityPoint-cameraPosition),cityNormal);
            float yaw=atan(ray.x,ray.z)/6.283185+.5;
            vec2 reflected=vec2(yaw,clamp(.21+.32*exposure+.47*ray.y,.025,.985));
            vec3 city=texture2D(cityView,reflected).rgb;
            float sunlit=pow(max(0.,dot(ray,normalize(vec3(.42,.19,-1.)))),16.);
            vec3 reflection=(city*(.29+.36*exposure)+vec3(1.,.36,.14)*sunlit*.65);
            reflection*=mix(vec3(1.),vec3(.22,.37,.68),cityNight);
            float phase=fract(address*.051);
            vec3 tint=mix(vec3(.63,.81,1.24),vec3(1.11,.88,.85),smoothstep(.12,.87,phase));
            outgoingLight*=tint*(.39+.56*skyAccess);
            reflection*=tint;
            outgoingLight+=facing*vec3(.38,.12,.056)*exposure*(1.-cityNight);
            outgoingLight+=reflection*room.b+lit;
            float canyon=1.-smoothstep(10.,85.,cityPoint.y);
            outgoingLight=mix(outgoingLight,vec3(.027,.048,.138),canyon*min(.54,length(cameraPosition-cityPoint)*.004));
            outgoingLight+=mix(vec3(.014,.019,.051),vec3(.009,.011,.033),cityNight);
            // Soft cool haze down at street level and warm light off upper floors.
            vec3 haze=mix(vec3(.056,.057,.147),vec3(.26,.119,.162),exposure);
            float depth=1.-exp(-length(cameraPosition-cityPoint)*.0021);
            outgoingLight=mix(outgoingLight,haze*(1.-.8*cityNight),depth*.47);
          #endif
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey=()=>far?'skyline':'facade';
    return mat;
  }
  return {
    walls:surfaces.map((s,i)=>({material:material(i,false),cols:s.cols,rows:s.rows})),
    distant:material(1,true)
  };
}
