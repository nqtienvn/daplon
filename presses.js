import * as THREE from 'three';

// Các chi tiết bắt vào khung và cụm piston. Giữ cùng kích thước mặt tiếp xúc.
export function customizePress(press, ram, head, column, beam, cylinder, beltY) {
  const parts = new Map();
  const metal = (color, metalness = .42) => new THREE.MeshStandardMaterial({color, metalness, roughness:.32});
  const chrome = metal(0xcad6dd, .85), graphite = metal(0x242a35), brass = metal(0xffb643,.68);
  const bolt = new THREE.CylinderGeometry(.006,.006,.008,6);
  const cube = new THREE.BoxGeometry();
  function build(machine) {
    const body = new THREE.Group(), tool = new THREE.Group();
    body.position.y = beltY;
    press.add(body);
    ram.add(tool);
    const paint = metal(machine.color,.25);
    const light = new THREE.MeshBasicMaterial({ color:machine.id === 'titan' ? 0xffcf55 : 0x56ffee });
    function add(parent,geo,mat,x,y,z) {
      const mesh = new THREE.Mesh(geo,mat);
      mesh.position.set(x,y,z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }
    function block(parent,mat,x,y,z,w,h,d) {
      const m = add(parent,cube,mat,x,y,z);
      m.scale.set(w,h,d);
      return m;
    }
    function tube(parent,mat,x,y,z,r,h) {
      return add(parent,new THREE.CylinderGeometry(r,r,h,24),mat,x,y,z);
    }
    if (machine.id === 'air') {
      tube(body,paint,0,.426,0,.043,.131);
      for (const y of [.36,.445]) tube(body,chrome,0,y,0,.049,.018);
      for (const s of [-1,1]) {
        const path = new THREE.CatmullRomCurve3([
          new THREE.Vector3(.035*s,.382,.01),new THREE.Vector3(.098*s,.398,0),
          new THREE.Vector3(.099*s,.49,-.071),new THREE.Vector3(.045*s,.515,-.19),
        ]);
        add(body,new THREE.TubeGeometry(path,20,.006,8,false),graphite,0,0,0);
        tube(body,brass,.04*s,.383,.01,.012,.023).rotation.z = Math.PI/2;
      }
      tube(tool,paint,0,.064,0,.033,.036);
    }
    if (machine.id === 'inox') {
      block(body,chrome,0,.428,-.018,.159,.18,.183);
      block(body,paint,0,.432,.078,.148,.11,.018);
      block(body,graphite,0,.432,.091,.119,.066,.012);
      for (let i=0;i<5;i++) block(body,light,.018*(i-2),.432,.098,.011,.028,.003);
      for (const s of [-1,1]) {
        block(body,chrome,s*.054,.211,-.173,.027,.48,.04);
        tube(tool,chrome,s*.028,.102,0,.009,.165);
      }
      block(tool,light,0,.018,0,.113,.006,.113);
      block(tool,paint,0,.026,0,.114,.012,.114);
    }
    if (machine.id === 'titan') {
      block(body,graphite,0,.451,-.036,.26,.225,.245);
      block(body,paint,0,.365,.089,.264,.058,.021);
      for (let i=-4;i<=4;i++) block(body,graphite,i*.028,.365,.101,.014,.055,.004).rotation.z=-.41;
      block(body,light,0,.335,.091,.256,.006,.01);
      for (const s of [-1,1]) {
        block(body,paint,s*.108,.183,-.16,.05,.53,.072);
        block(body,graphite,s*.108,.17,-.12,.029,.4,.014);
        block(body,light,s*.108,.17,-.111,.008,.35,.004);
        tube(body,graphite,s*.098,.462,.093,.057,.034).rotation.x=Math.PI/2;
        add(body,new THREE.TorusGeometry(.044,.009,8,32),brass,s*.098,.462,.115);
        tube(body,chrome,s*.098,.462,.116,.017,.018).rotation.x=Math.PI/2;
        tube(tool,brass,s*.035,.104,0,.014,.185);
      }
      block(tool,graphite,0,.034,0,.132,.034,.125);
      block(tool,light,0,.022,0,.135,.006,.128);
    }
    if (machine.price) {
      for (const s of [-1,1]) {
        add(tool,bolt,chrome,s*.041,0,.056).rotation.x=Math.PI/2;
        block(body,graphite,0,.21+s*.16,-.15,.104,.025,.022);
      }
    }
    return {body,tool,paint};
  }
  return machine => {
    if (!parts.has(machine.id)) parts.set(machine.id,build(machine));
    for (const [key,set] of parts) set.body.visible = set.tool.visible = key === machine.id;
    const {paint} = parts.get(machine.id);
    beam.material = column.material = paint;
    cylinder.material = machine.id === 'inox' ? chrome : graphite;
    head.material.color.setHex(machine.price ? machine.color : 0x9aa0a6);
    head.material.metalness = machine.price ? .4 : .85;
  };
}
