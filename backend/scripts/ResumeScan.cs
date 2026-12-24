using System;
using System.Runtime.InteropServices;
public static class ResumeScan {
    [DllImport("amsi.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int AmsiInitialize(string appName, out IntPtr context);
    [DllImport("amsi.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int AmsiScanBuffer(IntPtr context, byte[] bytes, uint size,
        string name, IntPtr session, out int verdict);
    [DllImport("amsi.dll", ExactSpelling=true)]
    static extern void AmsiUninitialize(IntPtr context);
    public static int Scan(byte[] data, string format) {
        IntPtr context;
        if (AmsiInitialize("MockMate", out context) != 0 || context == IntPtr.Zero) return -1;
        try {
            int result;
            if (AmsiScanBuffer(context, data, (uint)data.Length, "resume." + format,
                IntPtr.Zero, out result) != 0) return -1;
            return result;
        } finally { AmsiUninitialize(context); }
    }
    public static int Read(string format, int length) {
        if (length < 1 || length > 10485760) return 2;
        using (var reader = new System.IO.BinaryReader(Console.OpenStandardInput())) {
            var data = reader.ReadBytes(length);
            if (data.Length != length) return 2;
            int result = Scan(data, format);
            if (result == 0 || result == 1) Console.WriteLine("CLEAN");
            else if (result >= 16384) Console.WriteLine("REJECT");
            else return 2;
            return 0;
        }
    }
}
