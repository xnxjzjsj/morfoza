import bpy,numpy as np,sys
def dense(src,lv):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.wm.obj_import(filepath=src,forward_axis='Y',up_axis='Z'); o=bpy.context.selected_objects[0]
    m=o.modifiers.new('s','SUBSURF'); m.levels=lv; d=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(d).to_mesh(); n=len(e.vertices)
    V=np.zeros(n*3,'f'); e.vertices.foreach_get('co',V); N=np.zeros(n*3,'f'); e.vertices.foreach_get('normal',N); F=np.zeros(len(e.loops),'i'); e.loops.foreach_get('vertex_index',F); return V.reshape(-1,3).astype(float),N.reshape(-1,3).astype(float),F.reshape(-1,4)
