using System;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

public static class OsInterop
{
    [StructLayout(LayoutKind.Sequential)]
    private struct SystemPowerStatus
    {
        public byte ACLineStatus;
        public byte BatteryFlag;
        public byte BatteryLifePercent;
        public byte Reserved1;
        public int BatteryLifeTime;
        public int BatteryFullLifeTime;
    }

    [DllImport("kernel32.dll")]
    private static extern bool GetSystemPowerStatus(ref SystemPowerStatus status);

    public static string GetState()
    {
        bool wifi = false;

        try
        {
            foreach (NetworkInterface item in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (item.OperationalStatus == OperationalStatus.Up &&
                    item.NetworkInterfaceType == NetworkInterfaceType.Wireless80211)
                {
                    wifi = true;
                    break;
                }
            }
        }
        catch { }

        int? battery = null;
        bool acConnected = false;
        bool charging = false;

        try
        {
            SystemPowerStatus status = new SystemPowerStatus();
            if (GetSystemPowerStatus(ref status))
            {
                acConnected = status.ACLineStatus == 1;
                charging = status.BatteryFlag != 255 && (status.BatteryFlag & 8) != 0;
                if (status.BatteryLifePercent != 255)
                {
                    battery = status.BatteryLifePercent;
                }
            }
        }
        catch { }

        JavaScriptSerializer serializer = new JavaScriptSerializer();
        return serializer.Serialize(new
        {
            wifi = wifi,
            batteryPercent = battery,
            acConnected = acConnected,
            charging = charging
        });
    }
}
