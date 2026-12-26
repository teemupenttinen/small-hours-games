# A long robe, wet, let go of: it falls into a heap (Blender cloth). nice -n 15 blender -b -P tools/woods/below-robe.py -- out.bin [preview.png]; then gzip -9 out.bin to assets/woods/below-robe.bin and run below-bake.mjs
import bpy,sys,math,struct,random
a=sys.argv[sys.argv.index('--')+1:];random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True);C=bpy.context;S=C.scene
V=[];F=[]
def tube(nu,nv,f,twist=0):
    o=len(V)
    for j in range(nv):
        for i in range(nu): V.append(f(i/nu*2*math.pi,j/(nv-1)))
    for j in range(nv-1):
        for i in range(nu): F.append((o+j*nu+i,o+j*nu+(i+1)%nu,o+(j+1)*nu+(i+1)%nu,o+(j+1)*nu+i))
def body(a,t):   # t 0 neck .. 1 hem
    L=1.32;s=min(1,t/.13);sh=math.sin(s*math.pi/2)
    rx=.075+(.215-.075)*sh+.19*max(0,t-.13);rz=.07+(.12-.07)*sh+.22*max(0,t-.13);w=1+t*(.22*math.sin(a*5+.6)+.16*math.sin(a*8+2.1)+.12*math.sin(a*2+1));rx*=w;rz*=w
    z=1.36-(.05*s*s if t<.13 else .05+(t-.13)*L*1.02)
    return (math.cos(a)*rx,math.sin(a)*rz,z)
tube(76,66,body)
for k in(-1,1):
    def sl(a,t,k=k): r=.085+.03*t;d=.52*t;return (k*(.20+d*.55)+math.cos(a)*r*.8*k,math.sin(a)*r*.75,1.24-d*.80+math.cos(a)*r*.55)
    tube(26,28,sl)
m=bpy.data.meshes.new('r');m.from_pydata(V,[],F);m.update();ob=bpy.data.objects.new('r',m);C.collection.objects.link(ob)
ob.rotation_euler=(math.radians(38),math.radians(24),0);ob.location=(0,0,.30)
bpy.ops.mesh.primitive_plane_add(size=6);pl=C.object;pl.modifiers.new('c','COLLISION');pl.collision.thickness_outer=.004;pl.collision.cloth_friction=25
C.view_layer.objects.active=ob;c=ob.modifiers.new('cl','CLOTH');s=c.settings;s.quality=10;s.mass=.45;s.tension_stiffness=22;s.compression_stiffness=22;s.shear_stiffness=6;s.bending_stiffness=.06;s.air_damping=2.2;s.tension_damping=8;s.bending_damping=.6
q=c.collision_settings;q.collision_quality=4;q.distance_min=.005;q.use_self_collision=True;q.self_distance_min=.006;q.self_friction=8
N=150;S.frame_end=N;c.point_cache.frame_end=N
for f in range(1,N+1): S.frame_set(f)
d=C.evaluated_depsgraph_get();e=ob.evaluated_get(d);me=e.to_mesh();M=e.matrix_world;P=[M@v.co for v in me.vertices]
print('BOX',[(round(min(p[i] for p in P),3),round(max(p[i] for p in P),3)) for i in range(3)],len(P))
cx=sum(p.x for p in P)/len(P);cy=sum(p.y for p in P)/len(P)
with open(a[0],'wb') as f:
    for p in P: f.write(struct.pack('<3h',int(-(p.x-cx)*1e4),int(max(p.z,.001)*1e4),int((p.y-cy)*1e4)))
if len(a)>1:
    S.render.engine='BLENDER_WORKBENCH';S.display.shading.light='MATCAP';S.display.shading.show_cavity=True;cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));C.collection.objects.link(cam);S.camera=cam
    import mathutils
    cam.location=(cx+.3,cy-1.7,1.35);cam.rotation_euler=(mathutils.Vector((cx,cy,.05))-cam.location).to_track_quat('-Z','Y').to_euler();S.render.resolution_x=900;S.render.resolution_y=560;S.render.filepath=a[1];bpy.ops.render.render(write_still=True)
