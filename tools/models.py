import bpy as b, os
from math import *
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
def material(name,color,r,m=0,trans=0):
 a=b.data.materials.new(name); a.use_nodes=True
 p=a.node_tree.nodes.get('Principled BSDF').inputs
 for k,v in [('Base Color',(*color,1)),('Roughness',r),('Metallic',m),('Coat Weight',.45),('Transmission Weight',trans),('Subsurface Weight',.06 if name=='Porcelain' else 0)]:p[k].default_value=v
 return a
white=material('Porcelain',(1,.955,.87),.22)
warm=material('Ivory',(1,.87,.69),.23)
steel=material('Titanium',(.64,.65,.68),.23,1)
glass=material('MirrorGlass',(.91,.95,1),.065,1)
plastic=material('Polymer',(.81,.98,1),.14,0,.72)
pink=material('Jelly',(1,.145,.32),.18,0,.34)
def mesh(name,verts,faces,mat):
 d=b.data.meshes.new(name);d.from_pydata([(x,-z,y) for x,y,z in verts],[],faces);d.update()
 o=b.data.objects.new(name,d); b.context.collection.objects.link(o);o.data.materials.append(mat)
 for p in d.polygons:p.use_smooth=True
 return o
def rings(name,rows,mat,cap=True):
 n=len(rows[0]);l=len(rows)
 f=[(i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n) for i in range(l-1) for j in range(n)]
 if cap:f.extend([tuple(range(n)),tuple(reversed(range((l-1)*n,l*n)))])
 return mesh(name,sum(rows,[]),f,mat)
def angles(n):return [tau*j/n for j in range(n)]
def lathe(name,profile,mat,fn=lambda x,y,z:(x,y,z),n=64):
 return rings(name,[[fn(r*cos(t),y,r*sin(t)) for t in angles(n)] for y,r in profile],mat)
def active(o):
 b.ops.object.select_all(action='DESELECT');o.select_set(True);b.context.view_layer.objects.active=o
def mod(o,kind,**props):
 active(o);a=o.modifiers.new(kind,kind)
 for k,v in props.items():setattr(a,k,v)
 b.ops.object.modifier_apply(modifier=a.name)
# Crown, occlusal grooves and diverging roots
rows=[]
for y,r in [(-.42,.09),(-.28,.6),(-.09,.79),(.14,.84),(.48,.965),(.8,1), (1.03,.96),(1.2,.89),(1.31,.77),(1.34,.66),(1.32,.52),(1.26,.39),(1.21,.2),(1.18,.03)]:
 row=[]
 for t in angles(96):
  s=sin(t);c=cos(t);q=r/(s**4+c**4)**.25
  x=q*c;z=q*s
  h=max(0,y-.48)*(.13*sin(2*t+.2)**2-.22*exp(-55*x*x)-.14*exp(-55*z*z)+.045*x)
  row.append((x*(1+.025*sin(5*t+y)),y+h,z*.85*(1+.036*cos(6*t+y)-.07*exp(-50*(x-.08)**2))))
 rows.append(row)
tooth=rings('Molar',rows,white);active(tooth)
for side in [-1,1]:
 for z in [-1,1]:
  length=1.39+.05*side-.12*z
  o=lathe('Root',[(-length*h,r) for h,r in [(1,.02),(.97,.09),(.85,.16),(.61,.24),(.36,.33),(.14,.407),(-.09,.45),(-.24,.32)]],white,lambda x,y,w:(x+side*(.35-.16*y+.025*sin(y*5)),y,w+z*(.29-.145*y)),40)
  o.select_set(True)
b.ops.object.join()
tooth.data.remesh_voxel_size=.034
b.ops.object.voxel_remesh()
mod(tooth,'SMOOTH',factor=.85,iterations=26)
mod(tooth,'DECIMATE',ratio=.18)
for p in tooth.data.polygons:p.use_smooth=True
lathe('Implant',[(-1.32,.08),(-1.25,.17),(-1,.22),(.39,.31),(.42,.372),(.52,.38),(.54,.36),(.57,.32),(.62,.23),(.7,.235),(.74,.29),(1.23,.226),(1.28,.19),(1.28,.11),(1,.11)],steel)
rows=[]
for i in range(481):
 t=i*tau/48;y=-1.18+i/480*1.52;r=.19+(y+1.18)*.063
 rows.append([((r+d)*cos(t),y+h,(r+d)*sin(t)) for d,h in [(-.02,-.06),(.087,-.016),(.09,.008),(-.02,.051)]])
rings('Thread',rows,steel)
for i in range(3):lathe('Collar',[(.31+i*.041+h,r) for h,r in [(0,.313),(.015,.352),(.032,.314)]],steel)
def axial(x,y,z):return x,.79-z,y
lathe('Frame',[(-.095,.56),(-.06,.62),(.058,.62),(.086,.598),(.086,.56),(.04,.55)],steel,axial,96)
lathe('Reflection',[(.05,.555),(.078,.558)],glass,axial,96)
lathe('Handle',[(-2.28,.045),(-2.23,.118),(-.51,.118),(-.46,.103),(-.43,.078),(-.11,.055),(.24,.043)],steel)
for i in range(16):lathe('Grip',[(-1.17+i*.041+h,r) for h,r in [(0,.117),(.009,.124),(.025,.118)]],glass,n=32)
# Separate ceramic crown on the implant abutment
o=lathe('ImplantCrown',[(.67,.31),(.73,.48),(.94,.59),(1.38,.66),(1.66,.48),(1.7,.25),(1.59,.07)],white,lambda x,y,z:(x,y+.10*sin(x*6)*sin(z*6)*max(0,y-1),z))
mod(o,'SUBSURF',levels=1)
for i in range(4):
 o=lathe('Veneer',[(-.64,.35),(-.61,.456),(-.45,.49),(.26,.465),(.52,.385),(.66,.21),(.68,.05)],warm,lambda x,y,z:(x+i*1.03-1.545,y+.11*(i-1.5)**2,z*.34-.45*x*x-.11*(i-1.5)**2))
 mod(o,'SUBSURF',levels=2)
# Separate crowns and matching tray
for i in range(-6,7):
 a=i*.225
 for shell in [False,True]:
  k=1.09 if shell else 1
  def arch(x,y,z):
   x*=k;z*=k
   return (3.4*sin(a)+x*cos(a)+z*sin(a),k*y,3.8*cos(a)-2.4+z*cos(a)-x*sin(a))
  o=lathe(('Tray' if shell else 'Arch')+str(i),[(-.52,.23),(-.49,.38),(-.31,.415),(.26,.415),(.48,.32),(.54,.14)],plastic if shell else white,arch,20)
  mod(o,'SUBSURF',levels=1)
# Gingival arch and continuous scalloped edge of the aligner
gum=material('Gingiva',(.79,.237,.205),.35)
for base in [True,False]:
 rows=[]
 for j in range(129):
  a=(j/128-.5)*3
  f=min(1.,.26+min(j,128-j)*.19)
  row=[]
  for t in angles(24):
   r=cos(t)*(.52 if base else .039)*f+(0 if base else .382-.056*cos(a*tau/.225+pi))
   y=(-.64+.43*sin(t)*f if base else -.32+.048*sin(t)+.052*cos(a*tau/.225))
   row.append(((3.4+r)*sin(a),y,(3.8+r)*cos(a)-2.4))
  rows.append(row)
 rings('ArchBase' if base else 'TrayEdge',rows,gum if base else plastic)
# Ribbon cross section around a spiral. Runtime morphs the path.
rows=[]
for i in range(181):
 t=i/180
 rows.append([(1.56*cos(10*t),2*t-1+.23*cos(a),1.56*sin(10*t)+.024*sin(a)) for a in angles(16)])
band=rings('Ribbon',rows,pink,False)
uv=band.data.uv_layers.new()
for loop in band.data.loops:
 i,j=divmod(loop.vertex_index,16);uv.data[loop.index].uv=(i/180,j/16)
b.ops.export_scene.gltf(filepath=os.path.abspath('public/dentist.glb'),export_format='GLB',export_animations=False)
