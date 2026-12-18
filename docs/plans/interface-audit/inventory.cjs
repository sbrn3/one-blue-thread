// Read-only source inventory. Run from the repository root with Node.
// This inventories syntax; it does not claim that a control works on a device.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => {
    const p = path.join(dir,e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.tsx') ? [p] : [];
  });
}
const files = [path.join(root,'App.tsx'), ...walk(path.join(root,'src'))];
const inventory = files.map(file => {
  const source = fs.readFileSync(file,'utf8');
  const ast = ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const item = {file:path.relative(root,file).replaceAll('\\','/'), lines:source.split('\n').length,
    components:[], controls:[], text:[], styles:[], state:[], imports:[]};
  const line = n => ast.getLineAndCharacterOfPosition(n.getStart(ast)).line + 1;
  function visit(n) {
    if(ts.isImportDeclaration(n)) item.imports.push(n.moduleSpecifier.text);
    if(ts.isFunctionDeclaration(n) && n.name) item.components.push({name:n.name.text,line:line(n)});
    if(ts.isCallExpression(n) && n.expression.getText(ast)==='useState') item.state.push({line:line(n),code:n.parent.getText(ast)});
    if(ts.isCallExpression(n) && n.expression.getText(ast)==='StyleSheet.create') item.styles.push({line:line(n),code:n.arguments[0]?.getText(ast)});
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) {
      const tag=n.tagName.getText(ast);
      const props=n.attributes.properties.filter(ts.isJsxAttribute).map(a=>({name:a.name.getText(ast),value:a.initializer?.getText(ast)||'true'}));
      if(props.some(a=>/^on[A-Z]|accessibility|label|title|summary|animationType/.test(a.name)) || /Pressable|Switch|TextInput|Button|Chip|Modal|Sheet/.test(tag))
        item.controls.push({tag,line:line(n),props});
    }
    if(ts.isJsxText(n)) {const text=n.text.replace(/\s+/g,' ').trim();if(text)item.text.push({line:line(n),text});}
    ts.forEachChild(n,visit);
  }
  visit(ast);
  return item;
});
fs.writeFileSync(path.join(__dirname,'source-inventory.json'),JSON.stringify({
  baseline:'5a9b199',method:'TypeScript AST inventory of App.tsx and every src/**/*.tsx; no runtime claims',files:inventory
},null,2)+'\n');
console.log(JSON.stringify({files:inventory.length,controls:inventory.reduce((n,f)=>n+f.controls.length,0),styleSheets:inventory.reduce((n,f)=>n+f.styles.length,0)}));
