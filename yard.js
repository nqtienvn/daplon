import * as THREE from 'three';

// Bãi phế liệu thu nhỏ. Gom các chi tiết tĩnh theo hình học để giảm số lần vẽ.
export function buildYard(scene) {
  let seed = 253;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const yard = new THREE.Group();
  scene.add(yard);
  scene.background = new THREE.Color('#c4dfed');
  scene.fog = new THREE.FogExp2('#b9c7cc', .066);
  const box = new THREE.BoxGeometry();
  const drum = new THREE.CylinderGeometry(.5, .5, 1, 24);
  const tire = new THREE.TorusGeometry(.37, .13, 8, 24);
  const roof = new THREE.CylinderGeometry(.5, .5, 1, 4);
  const paint = new THREE.MeshStandardMaterial({ roughness:.78, metalness:.12 });
  const batches = new Map();
  function part(parent, shape, color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    const obj = new THREE.Object3D();
    obj.position.set(x,y,z);
    obj.scale.set(w,h,d);
    obj.rotation.set(rx,ry,rz);
    parent.add(obj);
    if (!batches.has(shape)) batches.set(shape, []);
    batches.get(shape).push({ obj, color });
  }
  const block = (parent,...args) => part(parent,box,...args);
  function group(x,z,yaw) {
    const obj = new THREE.Group();
    obj.position.set(x,0,z);
    obj.rotation.y = yaw;
    yard.add(obj);
    return obj;
  }
  function texture(w,h,draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }
  const gravel = texture(512,512,ctx => {
    ctx.fillStyle = '#756f63';
    ctx.fillRect(0,0,512,512);
    for (let i=0;i<28000;i++) {
      ctx.fillStyle = random()>.5 ? '#e9d6b329' : '#19191833';
      ctx.fillRect(random()*512,random()*512,1+random()*3,1+random()*2);
    }
  });
  gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
  gravel.repeat.set(12,12);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30,30),
    new THREE.MeshStandardMaterial({map:gravel,roughness:1}));
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  scene.add(floor);
  const rubber = 0x17191d, iron = 0x45484a, rust = 0x803c21, trim = 0xc9b798;
  const glass = 0x294353, dark = 0x202830;
  const shadowMap = texture(64,64,c => {
    const g = c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#100d0ac9'); g.addColorStop(.62,'#100d0a8f'); g.addColorStop(1,'#100d0a00');
    c.fillStyle=g; c.fillRect(0,0,64,64);
  });
  const shadow = new THREE.MeshBasicMaterial({ map:shadowMap,transparent:true,depthWrite:false });
  function shade(parent,w,d) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(w,d),shadow);
    patch.rotation.x=-Math.PI/2;
    patch.position.y=.003;
    parent.add(patch);
  }
  shade(yard,2.6,1.2);
  // Xe cũ trên bệ sửa chữa, một bên mất bánh hoặc mở nắp ca-pô.
  function car(x,z,yaw,color,broken=false,raised=false) {
    const g = group(x,z,yaw);
    if (raised) {
      const rack = group(x,z,yaw);
      shade(rack,2.2,1.95);
      block(rack,iron,0,.49,0,.98,.1,1.7);
      for (const side of [-1,1]) {
        block(rack,rust,side*.48,.49,0,.06,.12,1.82);
        block(rack,0xc89134,0,.49,side*.85,.97,.082,.025);
        for (const end of [-1,1]) {
          block(rack,iron,side*.42,.24,end*.61,.11,.48,.11);
        }
      }
      g.position.y = .54;
      g.scale.setScalar(.79);
    }
    shade(g,2.5,1.19);
    const chassis = new THREE.Group();
    g.add(chassis);
    if (broken) { chassis.rotation.x=.115; chassis.position.y=-.06; }
    const b = (...args) => block(chassis,...args);
    b(iron,0,.22,0,.71,.15,1.78);
    b(color,0,.346,0,.77,.195,1.8);
    b(color,0,.46,-.7,.755,.07,.39);
    b(glass,0,.555,-.09,.698,.246,.78);
    b(glass,0,.552,.332,.69,.29,.034,.53);
    b(glass,0,.555,-.508,.68,.28,.035,-.44);
    b(color,0,.696,-.09,.735,.053,.765,0,0,broken ? -.038 : 0);
    b(iron,0,.45,.64,.69,.035,.45);
    if (broken) {
      b(color,0,.468,.65,.745,.052,.49,.06,0,-.046);
    } else {
      b(dark,0,.465,.63,.6,.065,.37);
      b(iron,0,.516,.62,.26,.09,.25);
      b(color,0,.662,.528,.74,.035,.475,-1.08);
      b(iron,0,.649,.548,.6,.022,.35,-1.08);
    }
    b(dark,0,.357,.907,.45,.122,.02);
    for (let i=0;i<5;i++) b(iron,0,.31+i*.023,.922,.42,.009,.016);
    b(trim,0,.215,.935,.83,.053,.08,0,broken?.1:0,broken?.095:0);
    b(trim,0,.228,-.92,.81,.058,.065);
    b(0xd9c694,0,.234,.982,.19,.057,.01);
    for (const side of [-1,1]) {
      const sx = side*.355;
      b(color,sx,.558,.332,.036,.295,.04,.53);
      b(color,sx,.555,-.508,.04,.288,.065,-.44);
      b(color,sx,.56,-.087,.027,.24,.044);
      b(trim,sx,.444,-.08,.032,.017,.965);
      b(iron,side*.388,.335,-.1,.008,.18,.009);
      b(trim,side*.394,.398,-.01,.016,.014,.085);
      b(trim,side*.394,.398,-.376,.016,.014,.085);
      b(color,side*.418,.48,.29,.102,.043,.067);
      b(0xaa2620,side*.285,.37,-.905,.159,.077,.018);
      part(chassis,drum,iron,side*.298,.369,.906,.15,.04,.15,Math.PI/2);
      part(chassis,drum,broken && side===1 ? rubber : 0xede1b9,side*.298,.369,.93,.117,.018,.117,Math.PI/2);
      for (const end of [-1,1]) {
        const missing = broken && end===1 && side===-1;
        const wy = missing ? .115 : .17;
        part(chassis,drum,rubber,side*.387,.21,end*.59,missing ? .27 : .36,.017,missing ? .27 : .36,0,0,Math.PI/2);
        if (missing) block(g,rust,side*.4,.033,end*.59,.17,.066,.22);
        if (!missing) part(g,tire,rubber,side*.396,wy,end*.59,.35,.35,.44,0,Math.PI/2);
        part(g,drum,missing ? rust : iron,side*.4,wy,end*.59,.184,.107,.184,0,0,Math.PI/2);
        part(g,drum,trim,side*.46,wy,end*.59,.087,.015,.087,0,0,Math.PI/2);
      }
      for (let j=0;j<20;j++) {
        b(j%3 ? rust : 0xab6538,side*.386,.265+random()*.149,random()*1.66-.83,
          .006,.01+random()*.036,.012+random()*.084,random()*.6);
      }
    }
    // Kính nứt và vài mảng sơn bong ở mặt trước.
    for (const a of [-.65,.45,1.2]) b(0x96a5a3,.119,.569,.348,.004,.137,.005,.53,0,a);
    for (let j=0;j<12;j++) b(rust,random()*.68-.34,.27+random()*.158,.901,.05,.018,.006);
  }
  car(-1.95,-2.45,1.42,0x32787a,true,true);
  car(.18,-2.53,-.68,0xc16a29,false,true);
  car(-2.83,.55,2.37,0x9d3824);
  car(2.92,.48,-1.09,0x577557,true);
  car(.14,3.22,-2.21,0x9e4731,true);

  function garage(x,z,yaw) {
    const g = group(x,z,yaw);
    const b = (...args) => block(g,...args);
    b(0x922d24,0,.79,-.94,3.9,1.58,1.88);
    for (let j=0;j<50;j++) b(0xb84330,-1.92+j*.078,.79,.01,.018,1.57,.02);
    part(g,roof,0xa42d22,0,1.58,-.95,3.94,1.9,.88,Math.PI/2);
    for (const s of [-1,1]) {
      b(iron,1.04*s,1.83,-.92,2.17,.074,2.24,0,0,-s*.23);
      b(trim,1.04*s,1.83,.215,2.18,.069,.05,0,0,-s*.23);
      b(trim,1.93*s,.8,.02,.078,1.6,.08);
      b(iron,1.37*s,.914,.049,.77,.6,.041);
      for (let i=0;i<3;i++) for (let k=0;k<2;k++) {
        b(k ? 0x52727c : glass,1.37*s+(i-1)*.241,.776+k*.28,.073,.215,.25,.026);
      }
    }
    b(dark,0,.637,.042,1.69,1.275,.076);
    for (let i=0;i<9;i++) b(iron,0,1.22-i*.076,.093,1.62,.067,.034);
    for (const s of [-1,1]) b(trim,.875*s,.66,.087,.068,1.32,.08);
    const label = texture(768,144,c => {
      c.fillStyle='#19313a'; c.fillRect(0,0,768,144);
      c.strokeStyle='#edcc86'; c.lineWidth=7; c.strokeRect(8,8,752,128);
      c.fillStyle='#ffda8a'; c.font='900 97px system-ui'; c.textAlign='center';
      c.fillText('GARA  07',384,108);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.63,.3),new THREE.MeshBasicMaterial({map:label}));
    sign.position.set(0,1.46,.116);
    g.add(sign);
  }
  garage(-2.58,-4.25,.12);
  garage(4.45,-.7,-Math.PI/2);
  for (const [x,z,n] of [[-.61,-1.23,3],[-.31,-1.39,2],[1.22,-1.16,4],[-2,.1,3],[1.58,1.48,5]]) {
    const g = group(x,z,0);
    shade(g,.58,.58);
    for (let i=0;i<n;i++) part(g,tire,rubber,.03*random(),.06+i*.11,0,.395,.395,.46,Math.PI/2,0,.08*i);
  }
  // Hàng rào tôn, cột đèn và các thùng dầu cũ bao quanh sân.
  for (let k=0;k<4;k++) {
    const wall = group(0,0,k*Math.PI/2);
    for (let i=-9;i<=9;i++) {
      block(wall,i%2 ? 0x526365 : 0x445457,i*.64,.56,-5.65,.635,1.12,.05);
      block(wall,iron,i*.64+.32,.62,-5.6,.052,1.24,.06);
      if(i%5===0) {
        block(wall,iron,i*.64,1.31,-5.48,.06,2.62,.06);
        block(wall,iron,i*.64,2.61,-5.44,.63,.046,.14);
        block(wall,0xf5e5b2,i*.64,2.58,-5.38,.54,.032,.08);
      }
    }
    for (let j=0;j<3;j++) {
      const x = 1.54+j*.367, z = -2.4+random()*.25;
      part(wall,drum,j===1 ? rust : 0x496261,x,.258,z,.32,.516,.32);
      for (const y of [.04,.17,.35,.511]) part(wall,drum,iron,x,y,z,.335,.019,.335);
    }
  }
  yard.updateMatrixWorld(true);
  for (const [geometry, parts] of batches) {
    const mesh = new THREE.InstancedMesh(geometry,paint,parts.length);
    parts.forEach(({obj,color},i) => {
      mesh.setMatrixAt(i,obj.matrixWorld);
      mesh.setColorAt(i,new THREE.Color(color));
      obj.removeFromParent();
    });
    scene.add(mesh);
  }
}
