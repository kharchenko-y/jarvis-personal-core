# Simulates native call results in memory. No kernel API or child process is used.
param([Parameter(Mandatory = $true)][string]$Launcher)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Text;

public struct Acq2bStartupInfo { public uint cb; }
public struct Acq2bProcessInfo { public IntPtr process, thread; }
public struct Acq2bBasicLimits { public uint flags; }
public struct Acq2bExtendedLimits { public Acq2bBasicLimits basic; }

public static class JarvisAcq2bJob {
    public static readonly List<string> Calls = new List<string>();
    public static bool TerminateResult;
    public static uint WaitResult;

    private static void Expect(bool condition) {
        if (!condition) throw new InvalidOperationException("unexpected synthetic native call");
    }

    public static IntPtr CreateJobObjectW(IntPtr attributes, string name) { return new IntPtr(1); }
    public static bool SetHandleInformation(IntPtr job, uint mask, uint flags) { return true; }
    public static bool SetInformationJobObject(IntPtr job, int kind,
        ref Acq2bExtendedLimits limits, uint length) { return true; }
    public static bool QueryInformationJobObject(IntPtr job, int kind,
        out Acq2bExtendedLimits limits, uint length, IntPtr returnedLength) {
        limits = new Acq2bExtendedLimits();
        limits.basic.flags = 0x2000;
        return true;
    }

    public static bool CreateProcessW(string application, StringBuilder commandLine,
        IntPtr processAttributes, IntPtr threadAttributes, bool inheritHandles, uint flags,
        IntPtr environment, string currentDirectory, ref Acq2bStartupInfo startup, out Acq2bProcessInfo info) {
        Expect((flags & 4) == 4 && !inheritHandles);
        info = new Acq2bProcessInfo { process = new IntPtr(2), thread = new IntPtr(3) };
        Calls.Add("created_suspended");
        return true;
    }

    public static bool AssignProcessToJobObject(IntPtr job, IntPtr process) {
        Expect(job == new IntPtr(1) && process == new IntPtr(2));
        Calls.Add("assignment_refused");
        return false;
    }

    public static bool TerminateProcess(IntPtr process, uint exitCode) {
        Expect(process == new IntPtr(2));
        Calls.Add("terminate_child");
        return TerminateResult;
    }

    public static uint WaitForSingleObject(IntPtr process, uint ms) {
        Expect(process == new IntPtr(2) && ms > 0 && ms <= 5000);
        Calls.Add("wait_child");
        return WaitResult;
    }

    public static bool CloseHandle(IntPtr handle) {
        Calls.Add("close_" + handle.ToInt64());
        return true;
    }
}
'@

foreach ($scenario in @(
    @{ terminate = $true; wait = 0 },
    @{ terminate = $false; wait = 0 },
    @{ terminate = $false; wait = 258 }
)) {
    [JarvisAcq2bJob]::Calls.Clear()
    [JarvisAcq2bJob]::TerminateResult = $scenario.terminate
    [JarvisAcq2bJob]::WaitResult = $scenario.wait
    $reason = 'unexpected_success'
    try { & $Launcher } catch { $reason = $_.Exception.Message }
    [Console]::Out.WriteLine($reason + '|' + ([JarvisAcq2bJob]::Calls -join ','))
}
