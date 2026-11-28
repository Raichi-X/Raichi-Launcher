import org.objectweb.asm.*;
import org.objectweb.asm.tree.*;
import java.util.*;
import java.util.jar.*;

/** Static compatibility review of the exact mapped game and the compiled dev mod.
 * This catches missing Mixin methods/types/anchors before opening a game. Passing
 * it is never accepted as a substitute for actual gameplay verification. */
public class Pre1219MixinAudit {
    private static final String MIXIN="Lorg/spongepowered/asm/mixin/Mixin;";
    private static final String AT="Lorg/spongepowered/asm/mixin/injection/At;";
    private static final Map<String,ClassNode> game=new HashMap<>();
    private static JarFile gameJar;
    private static final Set<String> issues=new LinkedHashSet<>();
    private static int mixins,targets,methods,anchors;
    public static void main(String[] args)throws Exception{
        if(args.length!=2)throw new IllegalArgumentException("Pass exact mapped Minecraft and compiled development mod JARs");
        try(var jar=new JarFile(args[0]);var mod=new JarFile(args[1])){
            gameJar=jar;
            for(var entry:Collections.list(mod.entries())){
                if(!entry.getName().startsWith("in/raichi/client/")||!entry.getName().contains("/mixin/")||!entry.getName().endsWith(".class"))continue;
                ClassNode cls=read(mod,entry);var annotation=find(annotations(cls.visibleAnnotations,cls.invisibleAnnotations),MIXIN);
                if(annotation==null)continue;mixins++;
                List<String> names=new ArrayList<>();for(Object type:list(value(annotation,"value")))if(type instanceof Type t)names.add(t.getInternalName());
                for(Object name:list(value(annotation,"targets")))if(name instanceof String text)names.add(text.replace('.','/'));
                for(String name:names){
                    ClassNode target=load(name);if(target==null){if(name.startsWith("net/minecraft/"))issue(cls,name,"Target game class is missing");continue;}
                    targets++;
                    boolean mixinInterface=(cls.access&Opcodes.ACC_INTERFACE)!=0,targetInterface=(target.access&Opcodes.ACC_INTERFACE)!=0;
                    // A documented accessor interface may legally target an ordinary class.
                    boolean accessor=cls.methods.stream().anyMatch(m->accessor(m)!=null);
                    if(mixinInterface&&!targetInterface&&!accessor)issue(cls,name,"Target is a class but Mixin is an interface");
                    for(FieldNode field:cls.fields)if(find(annotations(field.visibleAnnotations,field.invisibleAnnotations),"Lorg/spongepowered/asm/mixin/Shadow;")!=null&&!hasField(target,field.name,field.desc))issue(cls,name,"Missing shadow field "+field.name+":"+field.desc);
                    for(MethodNode method:cls.methods)reviewMethod(cls,target,method);
                }
            }
            for(String issue:issues)System.out.println("REVIEW "+issue);
            System.out.printf("Static audit: %d mixins, %d game targets, %d injection selectors, %d invocation/field anchors, %d findings%n",mixins,targets,methods,anchors,issues.size());
            if(mixins==0||targets==0)throw new IllegalStateException("No game mixins were inspected");
            if(!issues.isEmpty())System.exit(1);
        }
    }
    private static ClassNode read(JarFile jar,JarEntry entry)throws Exception{
        try(var in=jar.getInputStream(entry)){var node=new ClassNode();new ClassReader(in).accept(node,0);return node;}
    }
    private static ClassNode load(String name)throws Exception{
        if(game.containsKey(name))return game.get(name);var entry=gameJar.getJarEntry(name+".class");if(entry==null)return null;
        var node=read(gameJar,entry);game.put(name,node);return node;
    }
    private static List<AnnotationNode> annotations(List<AnnotationNode> a,List<AnnotationNode> b){var list=new ArrayList<AnnotationNode>();if(a!=null)list.addAll(a);if(b!=null)list.addAll(b);return list;}
    private static AnnotationNode find(List<AnnotationNode> annotations,String desc){return annotations.stream().filter(a->a.desc.equals(desc)).findFirst().orElse(null);}
    private static Object value(AnnotationNode annotation,String key){if(annotation.values!=null)for(int n=0;n<annotation.values.size();n+=2)if(key.equals(annotation.values.get(n)))return annotation.values.get(n+1);return null;}
    private static List<?> list(Object item){return item instanceof List<?> items?items:item==null?List.of():List.of(item);}
    private static AnnotationNode accessor(MethodNode m){return annotations(m.visibleAnnotations,m.invisibleAnnotations).stream().filter(a->a.desc.endsWith("/Accessor;")||a.desc.endsWith("/Invoker;")).findFirst().orElse(null);}
    private static void issue(ClassNode mixin,String where,String detail){issues.add(mixin.name.substring(mixin.name.lastIndexOf('/')+1)+" -> "+where.replace('/','.')+": "+detail);}
    private static boolean hasField(ClassNode target,String name,String desc)throws Exception{
        if(target==null)return false;if(target.fields.stream().anyMatch(f->f.name.equals(name)&&f.desc.equals(desc)))return true;
        return target.superName!=null&&hasField(load(target.superName),name,desc);
    }
    private static boolean hasMethod(ClassNode target,String name,String desc)throws Exception{
        if(target==null)return false;if(target.methods.stream().anyMatch(m->m.name.equals(name)&&m.desc.equals(desc)))return true;
        if(target.superName!=null&&hasMethod(load(target.superName),name,desc))return true;
        for(String iface:target.interfaces)if(hasMethod(load(iface),name,desc))return true;return false;
    }
    private static boolean sameArgs(MethodNode handler,List<Type> expected,int count){
        var supplied=Type.getArgumentTypes(handler.desc);if(expected.size()!=count||supplied.length<count)return false;
        for(int i=0;i<count;i++){
            if(expected.get(i).equals(supplied[i]))continue;
            var parameterAnnotations=handler.invisibleParameterAnnotations;
            boolean coerced=parameterAnnotations!=null&&i<parameterAnnotations.length&&parameterAnnotations[i]!=null&&parameterAnnotations[i].stream().anyMatch(a->a.desc.equals("Lorg/spongepowered/asm/mixin/injection/Coerce;"));
            if(!coerced)return false;
        }return true;
    }
    private static int operationIndex(MethodNode handler){Type[] args=Type.getArgumentTypes(handler.desc);for(int i=0;i<args.length;i++)if(args[i].getDescriptor().equals("Lcom/llamalad7/mixinextras/injector/wrapoperation/Operation;"))return i;return -1;}
    private static void reviewMethod(ClassNode mixin,ClassNode target,MethodNode handler)throws Exception{
        var annotations=annotations(handler.visibleAnnotations,handler.invisibleAnnotations);
        var shadow=find(annotations,"Lorg/spongepowered/asm/mixin/Shadow;");
        if(shadow!=null&&!Boolean.FALSE.equals(value(shadow,"remap"))&&!hasMethod(target,handler.name,handler.desc))issue(mixin,target.name,"Missing shadow method "+handler.name+handler.desc);
        var access=accessor(handler);
        if(access!=null&&!Boolean.FALSE.equals(value(access,"remap"))&&value(access,"value") instanceof String declared&&!declared.isBlank()){
            if(access.desc.endsWith("/Accessor;")){
                var args=Type.getArgumentTypes(handler.desc);var fieldType=Type.getReturnType(handler.desc);if(fieldType.getSort()==Type.VOID&&args.length==1)fieldType=args[0];
                if(!hasField(target,declared,fieldType.getDescriptor()))issue(mixin,target.name,"Missing accessor field "+declared+":"+fieldType.getDescriptor());
            }else if(!declared.equals("<init>")&&!hasMethod(target,declared,handler.desc))issue(mixin,target.name,"Missing invoked method "+declared+handler.desc);
        }
        for(var annotation:annotations){
            // MixinExtras and Sponge injections both declare the selected method(s).
            boolean injection=annotation.desc.contains("/injection/")||annotation.desc.contains("/injector/");
            if(!injection||Boolean.FALSE.equals(value(annotation,"remap")))continue;
            for(Object selector:list(value(annotation,"method"))){
                if(!(selector instanceof String text))continue;methods++;
                int start=text.indexOf('(');String methodName=start<0?text:text.substring(0,start),descriptor=start<0?null:text.substring(start);
                if(methodName.contains(";")||methodName.contains("*"))continue;
                var selected=target.methods.stream().filter(m->m.name.equals(methodName)&&(descriptor==null||descriptor.equals(m.desc))).toList();
                if(selected.isEmpty()){
                    issue(mixin,target.name,"Missing injection method "+text+" ("+handler.name+")");continue;
                }
                if(annotation.desc.equals("Lorg/spongepowered/asm/mixin/injection/Inject;")){
                    Type[] supplied=Type.getArgumentTypes(handler.desc);int callback=-1;
                    for(int i=0;i<supplied.length;i++)if(supplied[i].getDescriptor().startsWith("Lorg/spongepowered/asm/mixin/injection/callback/CallbackInfo")){callback=i;break;}
                    if(callback>0){boolean signature=false;
                        for(MethodNode targetMethod:selected)if(sameArgs(handler,List.of(Type.getArgumentTypes(targetMethod.desc)),callback)){signature=true;break;}
                        if(!signature)issue(mixin,target.name,"Callback parameters differ from "+text+" ("+handler.name+handler.desc+")");
                    }
                }
                if(annotation.desc.endsWith("/WrapMethod;")){
                    int operation=operationIndex(handler);
                    if(operation<0||selected.stream().noneMatch(m->sameArgs(handler,List.of(Type.getArgumentTypes(m.desc)),operation)&&Type.getReturnType(m.desc).equals(Type.getReturnType(handler.desc))))
                        issue(mixin,target.name,"Wrapper parameters differ from "+text+" ("+handler.name+handler.desc+")");
                }
                for(Object at:list(value(annotation,"at"))){
                    if(!(at instanceof AnnotationNode node)||!node.desc.equals(AT))continue;
                    Object kind=value(node,"value"),anchor=value(node,"target");
                    if(!(anchor instanceof String targetRef)||!(kind instanceof String type)||!(type.equals("INVOKE")||type.equals("FIELD")))continue;
                    int ownerEnd=targetRef.indexOf(';');if(!targetRef.startsWith("L")||ownerEnd<2)continue;
                    String owner=targetRef.substring(1,ownerEnd),reference=targetRef.substring(ownerEnd+1);
                    int position=reference.indexOf(type.equals("FIELD")?':':'(');if(position<=0)continue;
                    String name=reference.substring(0,position),desc=reference.substring(position+(type.equals("FIELD")?1:0));
                    int ordinal=value(node,"ordinal") instanceof Integer i?i:-1;anchors++;
                    boolean matching=false,wrapperSignature=false;
                    for(MethodNode selectedMethod:selected){int count=0;
                        for(AbstractInsnNode insn:selectedMethod.instructions){
                            if(insn instanceof MethodInsnNode call&&type.equals("INVOKE")&&call.owner.equals(owner)&&call.name.equals(name)&&call.desc.equals(desc)){
                                if(ordinal<0||ordinal==count){var expected=new ArrayList<Type>();if(call.getOpcode()!=Opcodes.INVOKESTATIC)expected.add(Type.getObjectType(call.owner));expected.addAll(List.of(Type.getArgumentTypes(call.desc)));
                                    if(sameArgs(handler,expected,operationIndex(handler))&&Type.getReturnType(handler.desc).equals(Type.getReturnType(call.desc)))wrapperSignature=true;}
                                count++;
                            }
                            if(insn instanceof FieldInsnNode field&&type.equals("FIELD")&&field.owner.equals(owner)&&field.name.equals(name)&&field.desc.equals(desc))count++;
                        }
                        if(count>Math.max(-1,ordinal)&&count>0){matching=true;break;}
                    }
                    if(!matching)issue(mixin,target.name,"Missing "+type+" anchor "+targetRef+" in "+text+(ordinal>=0?" ordinal "+ordinal:""));
                    else if(type.equals("INVOKE")&&annotation.desc.endsWith("/WrapOperation;")&&!wrapperSignature)issue(mixin,target.name,"Invocation wrapper parameters differ from "+targetRef+" ("+handler.name+handler.desc+")");
                }
            }
        }
    }
}
