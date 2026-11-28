import com.sun.source.tree.*;
import com.sun.source.util.*;
import javax.tools.*;
import java.nio.file.*;
import java.util.*;

/** Build-time ownership index. Reads syntax only; never executes UI actions. */
public class SettingsResetIndex {
    static final Map<String,SortedSet<String>> fields=new TreeMap<>(), modules=new TreeMap<>();
    static final Map<String,String> single=Map.ofEntries(Map.entry("ScenePages","Scene"),Map.entry("SkinLayerPages","SkinLayers"),Map.entry("AttackFeedbackPages","AttackFeedback"),Map.entry("ItemPresentationPages","ItemPresentation"),Map.entry("ElytraPages","Elytra"),Map.entry("NativeMusicPages","NativeMusic"),Map.entry("NativeSurfacePages","NativeSurface"),Map.entry("TeamViewPages","TeamView"),Map.entry("HurtColorPages","HurtColor"),Map.entry("VisibleItemPages","VisibleItems"),Map.entry("TrainingPages","Training"),Map.entry("AutoPerspectivePages","AutoPerspective"),Map.entry("DebugPages","Debug"),Map.entry("ToastPages","Notifications"),Map.entry("IdleHudPages","IdleHud"),Map.entry("LogCarePages","LogCare"),Map.entry("CrosshairStudioScreen","Crosshair"),Map.entry("CreatorPages","Cosmetics"));
    static void record(Map<String,SortedSet<String>> target,List<String> scopes,String value){for(var scope:scopes)target.computeIfAbsent(scope,k->new TreeSet<>()).add(value);}
    static String subject(Tree tree){String s=tree.toString().replace("(","").replace(")","").strip();if(s.equals("moduleId")||s.equals("id"))return "M:";if(s.equals("page")||s.contains("groupedGeneralPage"))return "P:";return null;}
    static List<String> condition(ExpressionTree tree){var result=new ArrayList<String>();new TreeScanner<Void,Void>(){
        public Void visitMethodInvocation(MethodInvocationTree call,Void v){if(call.getMethodSelect() instanceof MemberSelectTree select&&select.getIdentifier().contentEquals("equals")&&call.getArguments().size()==1&&call.getArguments().getFirst() instanceof LiteralTree literal&&literal.getValue() instanceof String value){var prefix=subject(select.getExpression());if(prefix!=null)result.add(prefix+value);}return super.visitMethodInvocation(call,v);}
    }.scan(tree,null);return result;}
    static void scan(Tree tree,List<String> scopes){if(tree==null)return;new TreeScanner<Void,List<String>>(){
        @Override public Void visitIf(IfTree node,List<String> current){scan(node.getCondition(),current);var focused=condition(node.getCondition());scan(node.getThenStatement(),focused.isEmpty()?current:focused);scan(node.getElseStatement(),current);return null;}
        @Override public Void visitSwitch(SwitchTree node,List<String> current){scanCases(node.getExpression(),node.getCases(),current);return null;}
        @Override public Void visitSwitchExpression(SwitchExpressionTree node,List<String> current){scanCases(node.getExpression(),node.getCases(),current);return null;}
        void scanCases(ExpressionTree selector,List<? extends CaseTree> cases,List<String> current){String prefix=subject(selector);scan(selector,current);for(var c:cases){var next=new ArrayList<String>();if(prefix!=null)for(var e:c.getExpressions())if(e instanceof LiteralTree literal&&literal.getValue() instanceof String value)next.add(prefix+value);var selected=next.isEmpty()?current:next;scan(c.getStatements(),selected);scan(c.getBody(),selected);}}
        @Override public Void visitMemberSelect(MemberSelectTree node,List<String> current){String owner=node.getExpression().toString();if(owner.equals("c")||owner.equals("config")||owner.equals("RaichiClient.CONFIG"))record(fields,current,node.getIdentifier().toString());return super.visitMemberSelect(node,current);}
        @Override public Void visitMethodInvocation(MethodInvocationTree node,List<String> current){if(node.getMethodSelect() instanceof MemberSelectTree select&&Set.of("enabled","setEnabled").contains(select.getIdentifier().toString())&&!node.getArguments().isEmpty()&&node.getArguments().getFirst() instanceof LiteralTree literal&&literal.getValue() instanceof String value)record(modules,current,value);return super.visitMethodInvocation(node,current);}
    }.scan(tree,scopes);}
    public static void main(String[] args)throws Exception{
        Path source=Path.of(args[0]),output=Path.of(args[1]);var compiler=ToolProvider.getSystemJavaCompiler();
        try(var manager=compiler.getStandardFileManager(null,null,null);var files=Files.list(source)){
            var inputs=files.filter(p->p.getFileName().toString().endsWith("Pages.java")||Set.of("StudioSectionScreen.java","CrosshairStudioScreen.java").contains(p.getFileName().toString())).sorted().toList();
            var task=(JavacTask)compiler.getTask(null,manager,null,List.of("-proc:none"),null,manager.getJavaFileObjectsFromPaths(inputs));
            for(var unit:task.parse())for(var declaration:unit.getTypeDecls())if(declaration instanceof ClassTree type){String fallback=single.get(type.getSimpleName().toString());for(var member:type.getMembers())if(member instanceof MethodTree method&&(method.getName().toString().startsWith("build")||method.getName().contentEquals("initStudio")))scan(method.getBody(),fallback==null?List.of():List.of("P:"+fallback));}
        }
        var lines=new ArrayList<String>();var scopes=new TreeSet<>(fields.keySet());scopes.addAll(modules.keySet());for(var scope:scopes)lines.add(scope+"\t"+String.join(",",fields.getOrDefault(scope,new TreeSet<>()))+"\t"+String.join(",",modules.getOrDefault(scope,new TreeSet<>())));
        Files.createDirectories(output.getParent());Files.write(output,lines);System.out.println("Indexed "+lines.size()+" feature settings scopes");
    }
}
