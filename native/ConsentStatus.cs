using Microsoft.Win32;
using System;

// Machine, user and desktop-app preferences are independent. Never prompt
// for a sensor or change a consent key just to display the current status.
internal static class ConsentStatus {
    internal const string Root=@"SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\";
    internal static bool? Read(RegistryKey key) {
        string value=key==null?null:key.GetValue("Value") as string;
        if(value=="Allow")return true;
        if(value=="Deny")return false;
        return null;
    }
    internal static bool? Device(string cap) {
        try {
            if(cap=="location"&&Object.Equals(Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Microsoft\Windows\LocationAndSensors","DisableLocation",null),1))return false;
            using(var key=Registry.LocalMachine.OpenSubKey(Root+cap))return Read(key);
        }catch{return null;}
    }
}
