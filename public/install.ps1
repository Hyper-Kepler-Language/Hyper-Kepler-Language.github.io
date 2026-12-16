# Installs hkl on Windows: hklc.exe, the compiler, and hkl-lsp.exe, the language
# server for editors.
#
#   powershell -c "irm https://hyper-kepler-language.github.io/install.ps1 | iex"
#
# What it does:
#
#   1. finds the archive of the newest release for this processor (x64 or arm64) on
#      GitHub;
#   2. downloads it and checks it against the SHA256SUMS of the release, and stops if
#      they differ;
#   3. puts hklc.exe and hkl-lsp.exe into %LOCALAPPDATA%\hkl\bin, replacing what was
#      there, so running it again upgrades;
#   4. adds that directory to the PATH of the user (not of the machine: no
#      administrator needed), and to the PATH of this session;
#   5. says whether clang, which hklc builds programs with, is installed.
#
# Settings, as environment variables, set before it runs:
#
#   $env:HKL_VERSION = '0.4.0'      install this release instead of the newest
#   $env:HKL_INSTALL = 'D:\hkl'     install into D:\hkl\bin instead
#   $env:HKL_NO_MODIFY_PATH = '1'   leave the PATH of the user alone
#   $env:HKL_UNINSTALL = '1'        remove hklc, hkl-lsp and the PATH entry (the
#                                   entry stays with HKL_NO_MODIFY_PATH = '1')
#
# For example, in PowerShell:
#
#   $env:HKL_VERSION = '0.4.0'; irm https://hyper-kepler-language.github.io/install.ps1 | iex
#
# It works in Windows PowerShell 5.1 and in PowerShell 7. Everything is inside one
# script block, so nothing is left defined in the session that runs it.
#
# The source: https://github.com/Hyper-Kepler-Language/Hyper-Kepler-Language.github.io

& {
    $ErrorActionPreference = 'Stop'
    # Windows PowerShell draws a progress bar for every download, which is slow.
    $ProgressPreference = 'SilentlyContinue'

    $Repo = 'https://github.com/Hyper-Kepler-Language/hkl'
    $Site = 'https://hyper-kepler-language.github.io'
    $Programs = @('hklc.exe', 'hkl-lsp.exe')

    function Write-Step([string]$Text) {
        Write-Host $Text
    }

    # --- The system ----------------------------------------------------------------

    function Get-HklArch {
        # A 32-bit PowerShell on a 64-bit Windows sees x86 in PROCESSOR_ARCHITECTURE
        # and the real processor in PROCESSOR_ARCHITEW6432.
        $arch = $env:PROCESSOR_ARCHITEW6432
        if (-not $arch) { $arch = $env:PROCESSOR_ARCHITECTURE }
        switch ($arch) {
            'AMD64' { return 'x64' }
            'ARM64' { return 'arm64' }
            default { throw "hkl has no release for the processor $arch; there are archives for x64 and arm64" }
        }
    }

    # --- Downloads -----------------------------------------------------------------

    # Where a link redirects to, or $null. /releases/latest redirects to
    # /releases/tag/<tag>, without GitHub's API and its rate limit.
    function Get-HklRedirect([string]$Url) {
        try {
            $request = [System.Net.WebRequest]::Create($Url)
            $request.AllowAutoRedirect = $false
            $response = $request.GetResponse()
            try { return $response.Headers['Location'] } finally { $response.Close() }
        } catch {
            # PowerShell 7 reports a redirect that is not followed as an error.
            $e = $_.Exception
            while ($e) {
                if ($e -is [System.Net.WebException] -and $e.Response) {
                    try { return $e.Response.Headers['Location'] } finally { $e.Response.Close() }
                }
                $e = $e.InnerException
            }
            return $null
        }
    }

    # The tag (such as v0.4.1, or $null if the newest could not be named) and the link
    # that the files of that release are under.
    function Get-HklRelease {
        $version = $env:HKL_VERSION
        if ($version) {
            if ($version -notmatch '^v?[0-9][A-Za-z0-9.+-]*$') {
                throw "HKL_VERSION is not a version: $version"
            }
            $tag = if ($version.StartsWith('v')) { $version } else { "v$version" }
            return @{ Tag = $tag; Base = "$Repo/releases/download/$tag" }
        }
        $target = Get-HklRedirect "$Repo/releases/latest"
        if ($target -and ($target -match '/tag/(v[0-9][^/]*)$')) {
            # Every file comes from the same release, even if a new one is made while
            # this runs.
            $tag = $Matches[1]
            return @{ Tag = $tag; Base = "$Repo/releases/download/$tag" }
        }
        return @{ Tag = $null; Base = "$Repo/releases/latest/download" }
    }

    function Save-HklFile([string]$Url, [string]$File) {
        try {
            Invoke-WebRequest -Uri $Url -OutFile $File -UseBasicParsing
        } catch {
            $hint = ''
            if ($env:HKL_VERSION) { $hint = " (is $($env:HKL_VERSION) a release of hkl? See $Repo/releases)" }
            throw "could not download $Url$hint`n    $($_.Exception.Message)"
        }
    }

    # --- The checksum --------------------------------------------------------------

    function Test-HklChecksum([string]$File, [string]$Name, [string]$Sums) {
        $expected = $null
        foreach ($line in Get-Content -LiteralPath $Sums) {
            $fields = $line.Trim() -split '\s+'
            if ($fields.Count -eq 2 -and ($fields[1] -eq $Name -or $fields[1] -eq "*$Name")) {
                $expected = $fields[0].ToLowerInvariant()
                break
            }
        }
        if (-not $expected) { throw "SHA256SUMS of the release has no line for $Name" }
        $actual = (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -ne $expected) {
            throw "the checksum of $Name is wrong, so nothing was installed:`n    expected $expected`n    got      $actual"
        }
    }

    # --- PATH ----------------------------------------------------------------------

    # The PATH of the user is read and written in the registry, as it is stored:
    # entries such as %USERPROFILE%\bin stay as they are instead of being expanded,
    # and the value stays of the kind that is expanded (REG_EXPAND_SZ). $SubKey is
    # below HKEY_CURRENT_USER.
    function Get-HklPathValue([string]$SubKey, [string]$Name) {
        $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($SubKey)
        if (-not $key) { return '' }
        try {
            return [string]$key.GetValue($Name, '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        } finally {
            $key.Close()
        }
    }

    function Set-HklPathValue([string]$SubKey, [string]$Name, [string]$Value) {
        $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($SubKey)
        try {
            $key.SetValue($Name, $Value, [Microsoft.Win32.RegistryValueKind]::ExpandString)
        } finally {
            $key.Close()
        }
    }

    # Whether two entries of PATH name the same directory.
    function Test-HklSameDir([string]$One, [string]$Other) {
        $x = [Environment]::ExpandEnvironmentVariables($One.Trim()).TrimEnd('\')
        $y = [Environment]::ExpandEnvironmentVariables($Other.Trim()).TrimEnd('\')
        return [string]::Equals($x, $y, [StringComparison]::OrdinalIgnoreCase)
    }

    # Puts $Dir first in the PATH of the user, once. Returns whether it changed it.
    function Add-HklToPath([string]$Dir, [string]$SubKey = 'Environment', [string]$Name = 'Path') {
        $entries = @((Get-HklPathValue $SubKey $Name) -split ';' | Where-Object { $_ -ne '' })
        foreach ($entry in $entries) {
            if (Test-HklSameDir $entry $Dir) { return $false }
        }
        Set-HklPathValue $SubKey $Name ((@($Dir) + $entries) -join ';')
        return $true
    }

    # Takes $Dir out of the PATH of the user. Returns whether it was there.
    function Remove-HklFromPath([string]$Dir, [string]$SubKey = 'Environment', [string]$Name = 'Path') {
        $entries = @((Get-HklPathValue $SubKey $Name) -split ';' | Where-Object { $_ -ne '' })
        $kept = @($entries | Where-Object { -not (Test-HklSameDir $_ $Dir) })
        if ($kept.Count -eq $entries.Count) { return $false }
        Set-HklPathValue $SubKey $Name ($kept -join ';')
        return $true
    }

    # Tells Windows that the environment changed, so that new terminals started from
    # Explorer or the Start menu see the new PATH. It does not matter if it fails.
    function Send-HklEnvironmentChange {
        try {
            if (-not ('HklInstall.Environment' -as [type])) {
                Add-Type -Namespace HklInstall -Name Environment -MemberDefinition @'
[DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
'@
            }
            $result = [UIntPtr]::Zero
            # HWND_BROADCAST, WM_SETTINGCHANGE, SMTO_ABORTIFHUNG, 5 seconds
            [void][HklInstall.Environment]::SendMessageTimeout([IntPtr]0xffff, 0x1a, [UIntPtr]::Zero, 'Environment', 2, 5000, [ref]$result)
        } catch {
        }
    }

    function Add-HklToSessionPath([string]$Dir) {
        foreach ($entry in ($env:Path -split ';')) {
            if ($entry -and (Test-HklSameDir $entry $Dir)) { return }
        }
        $env:Path = "$Dir;$env:Path"
    }

    # --- clang ---------------------------------------------------------------------

    # clang builds programs for Windows against Microsoft's C runtime and the Windows
    # SDK, which come with the C++ tools of Visual Studio (the Build Tools are enough).
    function Show-HklBuildTools {
        $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
        if (Test-Path -LiteralPath $vswhere) {
            $found = & $vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 Microsoft.VisualStudio.Component.VC.Tools.ARM64 -requiresAny -property installationPath 2>$null
            if ($found) { return }
        }
        Write-Step ''
        Write-Step 'The C++ tools of Visual Studio were not found. clang needs them on Windows for'
        Write-Step "the C runtime and the Windows SDK that programs are linked with. To install them:"
        Write-Step '    winget install Microsoft.VisualStudio.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"'
    }

    function Show-HklClang {
        if ($env:HKL_CC) {
            Write-Step "hklc builds programs with HKL_CC: $($env:HKL_CC)"
            return
        }
        Show-HklBuildTools
        $clang = Get-Command clang -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($clang) {
            Write-Step "hklc builds programs with $($clang.Source)."
            return
        }
        Write-Step ''
        $llvm = Join-Path $env:ProgramFiles 'LLVM\bin'
        if (Test-Path -LiteralPath (Join-Path $llvm 'clang.exe')) {
            Write-Step "clang is installed in $llvm, but that directory is not on PATH."
            Write-Step 'hklc needs clang to build and run programs (hklc check works without it).'
            Write-Step "Add $llvm to PATH."
            return
        }
        Write-Step 'clang is not installed. hklc needs it to build and run programs (hklc check'
        Write-Step 'works without it). To install it:'
        Write-Step '    winget install LLVM.LLVM'
        Write-Step "If a new terminal does not find clang then, add $llvm to PATH."
    }

    # --- Install and uninstall -----------------------------------------------------

    function Get-HklBin {
        $root = $env:HKL_INSTALL
        if (-not $root) {
            if (-not $env:LOCALAPPDATA) { throw 'LOCALAPPDATA is not set; set HKL_INSTALL to the directory to install into' }
            $root = Join-Path $env:LOCALAPPDATA 'hkl'
        }
        return @{ Root = $root; Bin = (Join-Path $root 'bin') }
    }

    # Puts a new program in place of the old one. A program that is running cannot be
    # overwritten on Windows, but it can be renamed: the old one is moved aside first,
    # and removed if nothing runs it (else on the next run).
    function Install-HklProgram([string]$New, [string]$Target) {
        $old = $null
        if (Test-Path -LiteralPath $Target) {
            $old = "$Target.old-" + [Guid]::NewGuid().ToString('N').Substring(0, 8)
            [System.IO.File]::Move($Target, $old)
        }
        try {
            [System.IO.File]::Move($New, $Target)
        } catch {
            if ($old) { [System.IO.File]::Move($old, $Target) }
            throw
        }
        if ($old) { Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue }
    }

    function Install-Hkl {
        $arch = Get-HklArch
        $release = Get-HklRelease
        $dirs = Get-HklBin
        $bin = $dirs.Bin
        $asset = "hkl-windows-$arch.zip"

        if ($release.Tag) {
            Write-Step "Installing hkl $($release.Tag) for windows-$arch into $bin"
        } else {
            Write-Step "Installing the newest hkl for windows-$arch into $bin"
        }

        # TLS 1.2, which GitHub needs; older Windows PowerShell does not offer it by
        # itself.
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

        $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('hkl-install-' + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $tmp | Out-Null
        try {
            Save-HklFile "$($release.Base)/SHA256SUMS" (Join-Path $tmp 'SHA256SUMS')
            Save-HklFile "$($release.Base)/$asset" (Join-Path $tmp $asset)
            Test-HklChecksum (Join-Path $tmp $asset) $asset (Join-Path $tmp 'SHA256SUMS')

            Expand-Archive -LiteralPath (Join-Path $tmp $asset) -DestinationPath $tmp
            $from = Join-Path $tmp "hkl-windows-$arch"
            foreach ($program in $Programs) {
                if (-not (Test-Path -LiteralPath (Join-Path $from $program))) {
                    throw "the archive $asset has no hkl-windows-$arch\$program"
                }
            }

            New-Item -ItemType Directory -Path $bin -Force | Out-Null
            $bin = (Resolve-Path -LiteralPath $bin).ProviderPath
            # Old programs that were still running when they were replaced.
            Get-ChildItem -LiteralPath $bin -Filter '*.exe.old-*' | Remove-Item -Force -ErrorAction SilentlyContinue
            # The new programs are copied beside the old ones first (the temporary
            # directory may be on another drive), then renamed over them.
            foreach ($program in $Programs) {
                Copy-Item -LiteralPath (Join-Path $from $program) -Destination (Join-Path $bin "$program.new") -Force
            }
            foreach ($program in $Programs) {
                Install-HklProgram (Join-Path $bin "$program.new") (Join-Path $bin $program)
            }
        } finally {
            Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
            foreach ($program in $Programs) {
                $new = Join-Path $bin "$program.new"
                if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Force -ErrorAction SilentlyContinue }
            }
        }

        # hklc without arguments prints its usage: it starts on this machine. (What a
        # program writes to stderr is an error in Windows PowerShell under 'Stop'.)
        try {
            & {
                $ErrorActionPreference = 'Continue'
                & (Join-Path $bin 'hklc.exe') *> $null
            }
        } catch {
            Write-Step "warning: $bin\hklc.exe was installed but does not start on this machine: $($_.Exception.Message)"
        }
        $global:LASTEXITCODE = 0

        Write-Step ''
        $shown = if ($release.Tag) { $release.Tag } else { '(the newest release)' }
        Write-Step "Installed hkl ${shown}:"
        Write-Step "    $bin\hklc.exe      the compiler"
        Write-Step "    $bin\hkl-lsp.exe   the language server"
        Write-Step ''

        if ($env:HKL_NO_MODIFY_PATH -eq '1') {
            Write-Step 'PATH was left alone (HKL_NO_MODIFY_PATH=1). To use hkl in this session:'
            Write-Step "    `$env:Path = `"$bin;`$env:Path`""
        } else {
            if (Add-HklToPath $bin) {
                Send-HklEnvironmentChange
                Write-Step "Added $bin to the PATH of the user."
            } else {
                Write-Step "The PATH of the user already has $bin."
            }
            Add-HklToSessionPath $bin
            Write-Step 'This session finds hklc already; so do terminals opened from now on.'
        }
        Show-HklClang

        Write-Step ''
        Write-Step 'Next: write hello.hkl and run it with'
        Write-Step '    hklc run hello.hkl'
        Write-Step "Learn hkl at $Site/learn/install/"
    }

    function Uninstall-Hkl {
        $dirs = Get-HklBin
        $bin = $dirs.Bin
        foreach ($program in $Programs) {
            $file = Join-Path $bin $program
            if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force }
        }
        if (Test-Path -LiteralPath $bin) {
            Get-ChildItem -LiteralPath $bin -Filter '*.exe.old-*' | Remove-Item -Force -ErrorAction SilentlyContinue
            if (-not (Get-ChildItem -LiteralPath $bin -Force)) { Remove-Item -LiteralPath $bin -Force }
        }
        Write-Step "Removed hklc.exe and hkl-lsp.exe from $bin"
        if ($env:HKL_NO_MODIFY_PATH -eq '1') {
            Write-Step 'PATH was left alone (HKL_NO_MODIFY_PATH=1).'
        } elseif (Remove-HklFromPath $bin) {
            Send-HklEnvironmentChange
            Write-Step "Removed $bin from the PATH of the user."
        }
    }

    # PowerShell started only to run this (`powershell -c "..."`) ends with exit code 1
    # on an error. A window that someone typed `irm ... | iex` into stays open.
    function Exit-HklOnError {
        $words = @([Environment]::GetCommandLineArgs() | Select-Object -Skip 1)
        $command = @($words | Where-Object { $_ -match '^-{1,2}(c|co|com|comm|comma|comman|command|cwa|commandwithargs|e|ec|en|enc|encodedcommand)$|^/(c|command|e|ec|encodedcommand)$' })
        $noExit = @($words | Where-Object { $_ -match '^(-{1,2}|/)noe' })
        if ($command.Count -gt 0 -and $noExit.Count -eq 0) { exit 1 }
    }

    try {
        if ($env:HKL_UNINSTALL -eq '1') { Uninstall-Hkl } else { Install-Hkl }
    } catch {
        Write-Host "hkl install: error: $($_.Exception.Message)" -ForegroundColor Red
        Exit-HklOnError
    }
}
