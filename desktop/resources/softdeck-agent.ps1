param(
  [Parameter(Mandatory = $true)][ValidateSet('keys', 'media', 'mic', 'launch', 'selftest')][string]$Kind,
  [Parameter(Mandatory = $true)][string]$Value,
  [string]$Extra = ''
)
$ErrorActionPreference = 'Stop'

# SoftDeck agent: sends key combos, media keys and toggles the microphone mute on Windows.
# No native modules and no extra installs: everything uses built-in Windows APIs.
if (-not ('SoftNative' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class SoftNative {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint mapType);
  const uint KEYUP = 2;
  const uint EXT = 1;

  static void Tap(byte vk, bool extended) {
    uint flags = extended ? EXT : 0;
    byte scan = (byte)MapVirtualKey(vk, 0);
    keybd_event(vk, scan, flags, UIntPtr.Zero);
    System.Threading.Thread.Sleep(30);
    keybd_event(vk, scan, flags | KEYUP, UIntPtr.Zero);
  }

  static byte TokenVk(string token) {
    switch (token) {
      case "ctrl": case "control": return 0x11;
      case "alt": return 0x12;
      case "shift": return 0x10;
      case "win": case "meta": case "cmd": return 0x5B;
      case "enter": case "return": return 0x0D;
      case "esc": case "escape": return 0x1B;
      case "tab": return 0x09;
      case "space": return 0x20;
      case "backspace": return 0x08;
      case "delete": case "del": return 0x2E;
      case "insert": case "ins": return 0x2D;
      case "home": return 0x24;
      case "end": return 0x23;
      case "pageup": return 0x21;
      case "pagedown": return 0x22;
      case "up": return 0x26;
      case "down": return 0x28;
      case "left": return 0x25;
      case "right": return 0x27;
      case "printscreen": return 0x2C;
      case "pause": return 0x13;
    }
    if (token.Length >= 2 && token[0] == 'f') {
      int n;
      if (int.TryParse(token.Substring(1), out n) && n >= 1 && n <= 24) return (byte)(0x70 + n - 1);
    }
    if (token.Length == 1) {
      char c = char.ToUpperInvariant(token[0]);
      if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) return (byte)c;
      switch (c) {
        case '`': case '~': return 0xC0;
        case '-': case '_': return 0xBD;
        case '=': case '+': return 0xBB;
        case '[': case '{': return 0xDB;
        case ']': case '}': return 0xDD;
        case '\\': case '|': return 0xDC;
        case ';': case ':': return 0xBA;
        case '\'': case '"': return 0xDE;
        case ',': case '<': return 0xBC;
        case '.': case '>': return 0xBE;
        case '/': case '?': return 0xBF;
      }
    }
    throw new ArgumentException("Unknown key: " + token);
  }

  public static void SendCombo(string keys) {
    string[] parts = keys.Split(new char[] { '+' }, StringSplitOptions.RemoveEmptyEntries);
    List<byte> mods = new List<byte>();
    List<byte> all = new List<byte>();
    foreach (string raw in parts) {
      byte vk = TokenVk(raw.Trim().ToLowerInvariant());
      all.Add(vk);
      if (vk == 0x10 || vk == 0x11 || vk == 0x12 || vk == 0x5B) mods.Add(vk);
    }
    if (all.Count == 0) throw new ArgumentException("Empty shortcut");
    foreach (byte m in mods) {
      keybd_event(m, (byte)MapVirtualKey(m, 0), 0, UIntPtr.Zero);
      System.Threading.Thread.Sleep(15);
    }
    byte last = all[all.Count - 1];
    byte lastScan = (byte)MapVirtualKey(last, 0);
    keybd_event(last, lastScan, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(30);
    keybd_event(last, lastScan, KEYUP, UIntPtr.Zero);
    for (int i = mods.Count - 1; i >= 0; i--) {
      System.Threading.Thread.Sleep(15);
      keybd_event(mods[i], (byte)MapVirtualKey(mods[i], 0), KEYUP, UIntPtr.Zero);
    }
  }

  public static void MediaKey(string name) {
    byte vk;
    switch (name) {
      case "play-pause": vk = 0xB3; break;
      case "next": vk = 0xB0; break;
      case "prev": vk = 0xB1; break;
      case "stop": vk = 0xB2; break;
      case "volume-up": vk = 0xAF; break;
      case "volume-down": vk = 0xAE; break;
      case "volume-mute": vk = 0xAD; break;
      default: throw new ArgumentException("Unknown media command: " + name);
    }
    Tap(vk, true);
  }

  // --- CoreAudio interop: mute or unmute the default microphone ---
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom {}

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  }

  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
  }

  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr notify);
    int UnregisterControlChangeNotify(IntPtr notify);
    int GetChannelCount(out uint count);
    int SetMasterVolumeLevel(float level, ref Guid ctx);
    int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
    int GetMasterVolumeLevel(out float level);
    int GetMasterVolumeLevelScalar(out float level);
    int SetChannelVolumeLevel(uint index, float level, ref Guid ctx);
    int SetChannelVolumeLevelScalar(uint index, float level, ref Guid ctx);
    int GetChannelVolumeLevel(uint index, out float level);
    int GetChannelVolumeLevelScalar(uint index, out float level);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }

  public static void MicMute(string mode) {
    IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom());
    IMMDevice device;
    Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(1, 0, out device));
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object raw;
    Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out raw));
    IAudioEndpointVolume volume = (IAudioEndpointVolume)raw;
    bool current;
    Marshal.ThrowExceptionForHR(volume.GetMute(out current));
    bool target = mode == "mute" ? true : mode == "unmute" ? false : !current;
    Guid ctx = Guid.Empty;
    Marshal.ThrowExceptionForHR(volume.SetMute(target, ref ctx));
  }
}
'@
}

switch ($Kind) {
  'keys' { [SoftNative]::SendCombo($Value) }
  'media' { [SoftNative]::MediaKey($Value) }
  'mic' { [SoftNative]::MicMute($Value) }
  'launch' {
    if (-not (Test-Path -LiteralPath $Value)) { throw "App not found: $Value" }
    if ($Extra) { Start-Process -FilePath $Value -ArgumentList $Extra }
    else { Start-Process -FilePath $Value }
  }
  'selftest' { Write-Output 'ok' }
}
