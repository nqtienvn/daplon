import * as THREE from 'three';

// Bãi phế liệu thu nhỏ. Gom các chi tiết tĩnh theo hình học để giảm số lần vẽ.
export function buildYard(scene, gltf, manager) {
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
  const fence = new THREE.BoxGeometry();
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
  const loader = new THREE.TextureLoader(manager);
  function surface(name, u, v, color = 0xffffff) {
    function tiled(suffix) {
      const map = loader.load('assets/yard/' + name + suffix + '.jpg');
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(u,v);
      map.anisotropy = 4;
      return map;
    }
    const map = tiled('');
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      color, map, normalMap:tiled('_normal'), roughness:.86,
    });
  }
  const iron = 0x45484a, rust = 0x803c21, trim = 0xc9b798;
  const concrete = surface('worn_concrete_floor',10,10);
  const brick = surface('red_brick_03',2.2,1,0xff9782);
  const tin = surface('rusty_corrugated_iron',1.5,1.5);
  const door = surface('rusted_shutter',1,1);
  const weathered = surface('rusty_metal_02',1,1,0x887666);
  function slab(parent,material,x,y,z,w,h,d,rz=0) {
    const panel = new THREE.Mesh(box,material);
    panel.position.set(x,y,z);
    panel.scale.set(w,h,d);
    panel.rotation.z=rz;
    panel.receiveShadow=true;
    parent.add(panel);
    return panel;
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30,30),concrete);
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  scene.add(floor);
  // Bệ bê tông sau băng chuyền có viền thép ghép tấm.
  slab(yard, surface('worn_concrete_floor',4,2),0,.205,-3.55,11,.41,4.6);
  for (let i=-8;i<=8;i++) {
    slab(yard,weathered,i*.65,.20,-1.24,.646,.39,.025);
    for (const h of [.04,.35]) part(yard,drum,iron,i*.65-.28,h,-1.22,.023,.02,.023,Math.PI/2);
  }
  block(yard,iron,0,.40,-1.234,11,.032,.05);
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
  // Các bản sao dùng chung lưới và bộ ảnh của xe gốc.
  function scan(file, placements) {
    gltf.load('assets/yard/' + file, ({scene:model}) => {
      const bounds = new THREE.Box3().setFromObject(model, true);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z));
      model.traverse(o => {
        if (!o.isMesh) return;
        // Xe quét 3D dùng màu có sẵn nhưng GTAO vẫn cần pháp tuyến để tính bóng.
        if (!o.geometry.hasAttribute('normal')) o.geometry.computeVertexNormals();
        if (o.material.map) o.material.map.anisotropy = 4;
        if (o.material.isMeshBasicMaterial) o.material.toneMapped = false;
      });
      for (const [x,y,z,yaw,scale] of placements) {
        const g = group(x,z,yaw);
        g.position.y = y;
        g.scale.setScalar(scale);
        g.add(model.clone());
        if (file === 'multicab.glb') shade(g,3.3,5.4);
      }
    });
  }
  scan('wreck.glb', [
    [.27,.32,-2.89,-2.71,.39],
    [-4.25,-.07,2.21,-1.24,.42],
  ]);
  scan('multicab.glb', [
    [-2.27,.41,-2.73,-1.97,.435],
    [3.17,0,.45,1.04,.45],
    [-.3,0,3.34,.66,.43],
  ]);
  function garage(x,z,yaw) {
    const g = group(x,z,yaw);
    const b = (...args) => block(g,...args);
    g.position.y = z < -3 ? .41 : 0;
    slab(g,brick,0,.79,-.94,3.9,1.58,1.88);

    part(g,roof,0xa42d22,0,1.58,-.95,3.94,1.9,.88,Math.PI/2);
    for (const s of [-1,1]) {
      slab(g,tin,1.04*s,1.83,-.92,2.17,.074,2.24,-s*.23);
      b(trim,1.04*s,1.83,.215,2.18,.069,.05,0,0,-s*.23);
      b(trim,1.93*s,.8,.02,.078,1.6,.08);
      b(iron,1.37*s,.914,.049,.77,.6,.041);
      for (let i=0;i<3;i++) for (let k=0;k<2;k++) {
        const pane = slab(g,windowGlass,1.37*s+(i-1)*.241,.776+k*.28,.073,.215,.25,.026);
        pane.rotation.x = -.04 * k;
      }
    }
    b(dark,0,.637,.042,1.69,1.275,.076);
    slab(g,door,0,.68,.09,1.63,1.21,.03);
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
  const windowGlass = new THREE.MeshStandardMaterial({color:glass,metalness:.86,roughness:.21});
  garage(-3.28,-4.85,.12);
  garage(4.45,-.7,-Math.PI/2);
  gltf.load('assets/yard/tyre.gltf', ({scene:model}) => {
    const center = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
    model.position.sub(center);
    for (const [x,z,n] of [[-.61,-1.04,3],[-.29,-1.04,2],[1.35,-1.02,4],[-2.21,1.13,3],[1.58,1.48,5]]) {
      const g = group(x,z,0);
      shade(g,.6,.6);
      for (let i=0;i<n;i++) {
        const wheel = new THREE.Group();
        wheel.add(model.clone());
        wheel.scale.setScalar(.62);
        wheel.position.set(.02*random(),.052+i*.102,0);
        wheel.rotation.set(Math.PI/2,0,i*1.4);
        g.add(wheel);
      }
    }
  });
  // Hàng rào tôn, cột đèn và các thùng dầu cũ bao quanh sân.
  for (let k=0;k<4;k++) {
    const wall = group(0,0,k*Math.PI/2);
    for (let i=-9;i<=9;i++) {
      part(wall,fence,i%2 ? 0xafc8ca : 0x9caeb3,i*.64,.56,-5.65,.635,1.12,.05);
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
    const material = geometry === fence ? tin : geometry === drum ? weathered : paint;
    const mesh = new THREE.InstancedMesh(geometry,material,parts.length);
    parts.forEach(({obj,color},i) => {
      mesh.setMatrixAt(i,obj.matrixWorld);
      mesh.setColorAt(i,new THREE.Color(color));
      obj.removeFromParent();
    });
    scene.add(mesh);
  }
}
