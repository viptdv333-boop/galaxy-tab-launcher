const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),codes=['en','ru','fr','de','zh','it','mn','es','tr'];
const maps=Object.fromEntries(codes.map(c=>{try{return [c,JSON.parse(fs.readFileSync(path.join(root,'src/locales',c+'.json'),'utf8'))]}catch{return [c,{}]}}));
const source=JSON.parse(fs.readFileSync(path.join(__dirname,'locale-source.json'),'utf8'));
const keys=source.filter(s=>['GalaxyShell.cs','AndroidTray.cs','ExplorerHandoff.cs'].some(f=>fs.readFileSync(path.join(__dirname,f),'utf8').includes(JSON.stringify(s))));
const quote=s=>JSON.stringify(s).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const lines=keys.map(s=>'    { '+quote(s)+', new string[]{'+codes.map(c=>quote(c==='ru'?s:maps[c][s]||s)).join(',')+'} },');
const cs=`using System;\nusing System.IO;\nusing System.Collections.Generic;\nusing System.Globalization;\nstatic class ShellText {\n  static readonly string[] Codes={${codes.map(quote).join(',')}};\n  static int Language(){try{var file=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GalaxyShell","ui-language.txt");if(File.Exists(file)){int n=Array.IndexOf(Codes,File.ReadAllText(file).Trim());if(n>=0)return n;}}catch{}\n    int i=Array.IndexOf(Codes,CultureInfo.CurrentUICulture.TwoLetterISOLanguageName);return i<0?0:i;}\n  static readonly Dictionary<string,string[]> Texts=new Dictionary<string,string[]>{\n${lines.join('\n')}\n  };\n  public static string T(string text,params object[] args){if(text==null)return "";string[] values;string value=Texts.TryGetValue(text,out values)?values[Language()]:text;try{return args.Length==0?value:String.Format(value,args);}catch{return text;}}\n}\n`;
fs.writeFileSync(path.join(__dirname,'ShellText.cs'),cs,'utf8');
