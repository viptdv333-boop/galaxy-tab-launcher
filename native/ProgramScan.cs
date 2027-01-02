// Read-only inventory. Do not load executables, follow reparse points or run installers.
using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Web.Script.Serialization;
using System.Text.RegularExpressions;
using System.Text;
using Microsoft.Win32;

class ProgramScan {
  static readonly StringComparer CI=StringComparer.OrdinalIgnoreCase;
  static readonly HashSet<string> targets=new HashSet<string>(CI), seen=new HashSet<string>(CI);
  static readonly Dictionary<string,int> visited=new Dictionary<string,int>(CI);
  static readonly List<object> found=new List<object>();
  static readonly Regex ignoreDir=new Regex(@"^(?:win-unpacked$|(?:jdk|jre|jbr)[0-9]*$|safety$|.*(?:-backups|_build)$|(?:Codex|AndroidStudioProjects|Models|npm-cache|AppData|GalaxyShell|Microsoft|ProgramData|Documents|Downloads|Music|Pictures|Videos|AppRepository)$|[.$]|Windows$|ProgramData$|Program Files(?: \(x86\))?$|WindowsApps$|Users$|AppData$|Application Data$|System Volume Information$|Recovery$|PerfLogs$|OneDrive|iCloud|steamapps$|SteamLibrary$|XboxGames$|node_modules$|venv$|__pycache__|vendor$|cache$|logs$|tools$|temp$|tmp$|backup|.*(?:[_-]old|[_-]backup)$|redist|debug$|obj$|dist$|build$|dependencies$|sdk$|resources$|plugins$|drivers?$|runtime$|third.party|support$|locales$|installer|uninst|GalaxyQA-|.*[._-]test$)",RegexOptions.IgnoreCase);
  static readonly Regex common=new Regex(@"^(?:Portable(?:Apps)?|Apps|Programs|Software|Applications|Tools|Games|Emulators|Games Portable|Игры|Эмуляторы|Программы|Портативные|Софт)(?:[ _.-]|$)",RegexOptions.IgnoreCase);
  static readonly Regex skip=new Regex(@"(?:unins|uninst|setup|installer|(?:^|[-_. ])install|uninstall|update[r]?|unpack|crash|helper|reporter|redist|repair|service|watchdog|bootstrap|elevat|squirrel|telemetry|maintenance|notification|unzip|diagnostic|activate|supporttool|prereq|feedback|monitoring|sandbox|^test|^verify|^cef|^vc[._-]|^winrar-x|^windeployqt|^pyw$|^CheckMotion$|^EnableLoopback$|^profiler$|^TabTip$|^IEXPLORE$|^mso|^SKYPESERVER$|^wab(?:mig)?$|cleanup|splashscreen|compatibilitytool|^pythonw$|^QtWeb|^adb$|^galaxy(?:shell|tunnel|rightscheck)$|^(?:7zG|msiexec|mshta|rundll32|regsvr32|wscript|cscript|chrome_proxy|msedge_proxy|cmd|powershell|pwsh)$)",RegexOptions.IgnoreCase);
  static string Norm(string s){return Regex.Replace(s??"",@"[^\p{L}\p{Nd}]","").ToLowerInvariant();}
  static bool Match(string a,string b){
    a=Norm(a);b=Norm(b);return a.Length>=3&&b.Length>=3&&(a.StartsWith(b)||b.StartsWith(a));
  }
  static bool Gui(string file){
    using(var f=File.Open(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
    using(var r=new BinaryReader(f)){
      if(f.Length<256||r.ReadUInt16()!=0x5a4d)return false;
      f.Position=60;long start=r.ReadUInt32();
      if(start+96>f.Length)return false;
      f.Position=start;if(r.ReadUInt32()!=0x4550)return false;
      f.Position=start+22;if((r.ReadUInt16()&0x2000)!=0)return false;
      int magic=r.ReadUInt16();if(magic!=0x10b&&magic!=0x20b)return false;
      f.Position=start+24+68;return r.ReadUInt16()==2;
    }
  }
  static string Local(string s){
    if(String.IsNullOrWhiteSpace(s))return null;
    s=Environment.ExpandEnvironmentVariables(s.Trim().Trim('"')).Replace('/','\\');
    if(!Regex.IsMatch(s,@"^[A-Za-z]:\\")||s.IndexOf(':',2)>=0)return null;
    var drive=new DriveInfo(s.Substring(0,1));
    if(drive.DriveType!=DriveType.Fixed&&drive.DriveType!=DriveType.Removable)return null;
    return Path.GetFullPath(s);
  }
  static void Candidate(string file,string origin,string title=null){
    try{
      file=Local(file);
      if(file==null||!file.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)||targets.Contains(file)||seen.Contains(file))return;
      string stem=Path.GetFileNameWithoutExtension(file);
      if(skip.IsMatch(stem)||!File.Exists(file)||(File.GetAttributes(file)&(FileAttributes.ReparsePoint|FileAttributes.Offline|FileAttributes.Hidden|FileAttributes.System))!=0)return;
      if(Regex.IsMatch(file,@"\\(?:WindowsApps|Package Cache|Installer|WinSxS)\\",RegexOptions.IgnoreCase))return;
      if(origin=="running"&&file.StartsWith(Environment.GetFolderPath(Environment.SpecialFolder.Windows)+"\\",StringComparison.OrdinalIgnoreCase))return;
      if(!Gui(file)&&!(origin=="shell"&&(CI.Equals(stem,"wsl")||CI.Equals(stem,"control"))))return;
      var v=FileVersionInfo.GetVersionInfo(file);
      var desc=v.FileDescription??"";var product=v.ProductName??"";
      if(skip.IsMatch(v.InternalName??"")||skip.IsMatch(v.OriginalFilename??"")||skip.IsMatch(desc)||Regex.IsMatch(desc,@"(?:installation|установщик|установка |обновление |self.extract|SFX archive)",RegexOptions.IgnoreCase))return;
      if(origin=="registration"&&!Match(title,stem)&&!Match(title,product)&&!Match(title,desc))return;
      if(origin=="portable"&&Regex.IsMatch(stem,@"^.+(?:_test|testapp|_debug|_launcher32|proxy|_console)$",RegexOptions.IgnoreCase))return;
      string name=title;
      if(String.IsNullOrWhiteSpace(name))name=Match(stem,product)&&product.Length<=65?product:stem;
      if(name.Length>110)name=stem;
      seen.Add(file);
      found.Add(new {target=file,name=name.Trim(),origin=origin,product=product,company=v.CompanyName??"",version=v.ProductVersion??""});
    }catch{}
  }
  static void Registered(){
    foreach(var hive in new[]{RegistryHive.CurrentUser,RegistryHive.LocalMachine})
    foreach(var view in new[]{RegistryView.Registry64,RegistryView.Registry32})
    foreach(string sub in new[]{"App Paths","Uninstall"})try{
      using(var root=RegistryKey.OpenBaseKey(hive,view))
      using(var apps=root.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\"+sub)){
        if(apps==null)continue;
        foreach(string id in apps.GetSubKeyNames())try{
          using(var k=apps.OpenSubKey(id)){
            if(k==null)continue;
            if(sub=="App Paths"){
              string file=Local(k.GetValue("") as string);
              if(file!=null&&!file.StartsWith(Environment.SystemDirectory+"\\",StringComparison.OrdinalIgnoreCase))Candidate(file,"path");
              continue;
            }
            var name=k.GetValue("DisplayName") as string;
            if(String.IsNullOrWhiteSpace(name)||k.GetValue("ParentKeyName")!=null||Convert.ToInt32(k.GetValue("SystemComponent",0))==1||id.StartsWith("Steam App "))continue;
            var icon=Regex.Replace(k.GetValue("DisplayIcon") as string??"",@",\s*-?\d+\s*$","");
            Candidate(icon,"registration",name);
            var dir=Local(k.GetValue("InstallLocation") as string);
            if(dir==null||dir.Length<=3||!Directory.Exists(dir)||(File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)continue;
            foreach(var file in Directory.EnumerateFiles(dir,"*.exe").Take(80))Candidate(file,"registration",name);
          }
        }catch{}
      }
    }catch{}
  }
  static void Walk(string dir,int depth,bool top=false){
    try{
      int prior;
      if(dir==null||visited.TryGetValue(dir,out prior)&&prior>=depth||visited.Count>=12500)return;
      if((File.GetAttributes(dir)&(FileAttributes.ReparsePoint|FileAttributes.Offline))!=0)return;
      visited[dir]=depth;
      foreach(var file in Directory.EnumerateFiles(dir,"*.exe").Take(256))Candidate(file,"portable");
      if(depth==0)return;
      foreach(var sub in Directory.EnumerateDirectories(dir).Take(1024)){
        var name=Path.GetFileName(sub);bool extra=top&&common.IsMatch(name);
        if(!extra&&ignoreDir.IsMatch(name))continue;
        if((File.GetAttributes(sub)&(FileAttributes.Hidden|FileAttributes.System|FileAttributes.Offline|FileAttributes.ReparsePoint))!=0)continue;
        if(CI.Equals(name,"App")&&dir.EndsWith("Portable",StringComparison.OrdinalIgnoreCase))continue;
        Walk(sub,extra?5:depth-1);
      }
    }catch{}
  }
  static void ShellApps(){
    // AppsFolder resolves advertised MSI entries whose shortcut points at an icon.
    try{
      dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
      foreach(dynamic item in shell.NameSpace("shell:AppsFolder").Items())try{
        string p=item.Path;
        string file=Environment.ExpandEnvironmentVariables((string)item.ExtendedProperty("System.Link.TargetParsingPath")??"");
        if(!String.IsNullOrEmpty(file)&&!file.StartsWith("{")&&file.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)){
          if(!file.StartsWith(Environment.GetFolderPath(Environment.SpecialFolder.Windows)+"\\",StringComparison.OrdinalIgnoreCase))
             Candidate(file,"shell",(string)item.Name);
        }
        if(p.StartsWith("{6D809377-6AF0-444B-8957-A3773F02200E}\\",StringComparison.OrdinalIgnoreCase))
          Candidate(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),p.Substring(39)),"shell",(string)item.Name);
        if(CI.Equals(p,"Microsoft.WSL"))Candidate(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"WSL\wsl.exe"),"shell","WSL");
      }catch{}
    }catch{}
  }
  static string Field(string text,string key){
    return Regex.Match(text,"(?im)^\\s*\""+key+"\"\\s+\"([^\"\\r\\n]+)\"").Groups[1].Value;
  }
  static void Steam(){
    try{
      string root=Local(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam","SteamPath",null) as string);
      if(root==null)return;
      var libraries=new HashSet<string>(CI){root};
      string cfg=Path.Combine(root,"steamapps","libraryfolders.vdf");
      if(File.Exists(cfg)&&new FileInfo(cfg).Length<2000000)
        foreach(Match m in Regex.Matches(File.ReadAllText(cfg),"(?im)^\\s*\"path\"\\s+\"([^\"\\r\\n]+)\"")){
          string dir=Local(m.Groups[1].Value.Replace(@"\\",@"\"));
          if(dir!=null)libraries.Add(dir);
        }
      foreach(var lib in libraries)try{
        var dir=Path.Combine(lib,"steamapps");
        foreach(var file in Directory.EnumerateFiles(dir,"appmanifest_*.acf"))try{
          if(new FileInfo(file).Length>2097152)continue;
          string data=File.ReadAllText(file),id=Field(data,"appid"),name=Field(data,"name"),folder=Field(data,"installdir");
          int flags;long size;
          if(id=="228980"||!Regex.IsMatch(id,@"^\d+$")||String.IsNullOrWhiteSpace(name)||folder.Length==0||
             folder==".."||Path.GetFileName(folder)!=folder||!Int32.TryParse(Field(data,"StateFlags"),out flags)||(flags&4)==0||
             !Int64.TryParse(Field(data,"SizeOnDisk"),out size)||size<=0||!Directory.Exists(Path.Combine(dir,"common",folder)))continue;
          string icon=Path.Combine(root,"appcache","librarycache",id+"_icon.jpg");
          found.Add(new {steam=id,name=name,iconFile=File.Exists(icon)?icon:Path.Combine(root,"steam.exe")});
        }catch{}
      }catch{}
    }catch{}
  }
  [STAThread] static void Main(){
    Console.InputEncoding=new UTF8Encoding(false);Console.OutputEncoding=new UTF8Encoding(false);
    var json=new JavaScriptSerializer{MaxJsonLength=4194304};
    var input=json.Deserialize<Dictionary<string,string[]>>(Console.In.ReadToEnd());
    foreach(var file in input["targets"])if(!CI.Equals(Path.GetFileName(file),"control.exe"))targets.Add(file);
    ShellApps();Registered();Steam();
    Candidate(Path.Combine(Environment.SystemDirectory,"control.exe"),"shell",
      System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="ru"?"Панель управления":"Control Panel");
    if(input.ContainsKey("running"))foreach(var file in input["running"])Candidate(file,"running");
    foreach(string folder in input["roots"])try{Walk(Local(folder),3,true);}catch{}
    var profile=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    Walk(profile,2,true);
    foreach(var drive in DriveInfo.GetDrives())try{
      if((drive.DriveType==DriveType.Fixed||drive.DriveType==DriveType.Removable)&&drive.IsReady)
        Walk(drive.RootDirectory.FullName,1,true);
    }catch{}
    Console.Write(json.Serialize(found));
  }
}
