using System;
using System.IO;
using System.Runtime.InteropServices;

// One request per STA, so shell extensions and UAC never block the launcher.
internal static class FileOpen {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct ExecuteInfo {
        public int cbSize, fMask;
        public IntPtr hwnd;
        public string verb, file, parameters, directory;
        public int show;
        public IntPtr instance, idList, className, classKey;
        public int hotKey;
        public IntPtr icon, process;
    }
    [DllImport("shell32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern bool ShellExecuteExW(ref ExecuteInfo info);

    [STAThread]
    static int Main(string[] args) {
        try {
            if (args.Length != 2 || (args[0] != "open" && args[0] != "runas")) return 87;
            string file = args[1];
            if (!Path.IsPathRooted(file) || file.Length < 4 || file[1] != ':' ||
                file[2] != '\\' || file.IndexOf(':', 2) >= 0 || file.IndexOf('"') >= 0 ||
                !String.Equals(Path.GetFullPath(file),file,StringComparison.OrdinalIgnoreCase)) return 87;
            if (!File.Exists(file)) return 2;
            if ((File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) return 5;
            var info = new ExecuteInfo();
            info.cbSize = Marshal.SizeOf(typeof(ExecuteInfo));
            // SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI. Security prompts remain enabled.
            info.fMask = 0x100 | 0x400;
            info.file = file;
            info.directory = Path.GetDirectoryName(file);
            info.show = 1;
            if (args[0] == "runas") {
                info.verb = "runas";
                switch (Path.GetExtension(file).ToLowerInvariant()) {
                    case ".exe": case ".com": case ".lnk": case ".bat": case ".cmd": case ".msc":
                        break;
                    case ".msi":
                        info.file = Path.Combine(Environment.SystemDirectory, "msiexec.exe");
                        info.parameters = "/i \"" + file + "\"";
                        info.directory = Environment.SystemDirectory;
                        break;
                    case ".ps1":
                        info.file = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
                        info.parameters = "-NoProfile -File \"" + file + "\"";
                        info.directory = Environment.SystemDirectory;
                        break;
                    default: return 50;
                }
            }
            if (ShellExecuteExW(ref info)) return 0;
            int error = Marshal.GetLastWin32Error();
            return error != 0 ? error : 1;
        } catch (UnauthorizedAccessException) { return 5; }
          catch (Exception) { return 1; }
    }
}
