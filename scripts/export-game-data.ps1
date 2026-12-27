#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$GamePath,
    [Parameter(Mandatory)][string]$Destination,
    [ValidateSet('Standard','Diagnostic')][string]$Mode = 'Standard'
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tar = (Get-Command tar -CommandType Application | Select-Object -First 1).Source
$data = Join-Path (Get-Item -LiteralPath $GamePath).FullName 'NoRestForTheWicked_Data'
$streaming = Join-Path $data 'StreamingAssets'
$aa = Join-Path $streaming 'aa'
$version = Join-Path $streaming 'build_version.json'
$build = [string](Get-Content -Raw -LiteralPath $version | ConvertFrom-Json).SvnRevision
if ($build -notmatch '^[0-9]+$') { throw 'Invalid SvnRevision' }
$dir = [IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)).FullName
$suffix = if ($Mode -eq 'Diagnostic') { '-diagnostic' } else { '' }
$output = Join-Path $dir "fjord-game-data-$build$suffix.tar"
if (Test-Path -LiteralPath $output) { throw "Already exists: $output" }

# Unity script IDs selected from the PC class export. Type indices vary by bundle.
$iconTypes = @(
    '4d172ecf38f39ae4a8b9eed61c87b8bb','a7d6188e99acf0b31822c7976a5a3cfa',
    '3e3e01e5451076295d81990a46edb756','528742f801a9a7a1835838071f01a61f'
)
$duplicateScripts = @(
    '3bcaa24fe11a55788a3704e4c5a3856b','eb5d03afccaef2d3fb16da060f4c854b',
    'f9f64e81449bccb59e3eaa8c74e28b1f'
)
$prefabScripts = @(
    $duplicateScripts[0], '22fc8ffdf0a8a453508f92d42e85f770',
    '5731f6bc833cb3d31ed0f86b84a8736b','6dde42d8f178ff0e4512816e564e4799',
    '824eeed3b0b5da5d6c83cb84370428e2','d7daf06e1f1c5dbe67530a6091dcd306',
    'ff61b02b5b33b5e11ef2ca177d9c7214','bbc025db4b860065e29ccda1ccffddac',
    '5611859c0d473c9fb94a54506fef56ad','3f7c711fe06393cf9e7680a125c78225',
    '4bf7c6ab4106542e635b358b575cdebf'
)
function Read-BigEndian($reader, $width) {
    [long]$value = 0
    for ($k=0; $k -lt $width; $k++) { $value = ($value -shl 8) -bor $reader.ReadByte() }
    return $value
}
function Read-BundleLayout($group) {
    $files = @(Get-ChildItem -LiteralPath (Join-Path $aa 'StandaloneWindows64') -File -Filter "${group}_assets_all_*.bundle")
    if ($files.Count -ne 1) { throw "Expected one $group bundle, found $($files.Count)" }
    $file = $files[0]
    $r = [IO.BinaryReader]::new($file.OpenRead())
    $stream = $r.BaseStream
    try {
        if ([Text.Encoding]::ASCII.GetString($r.ReadBytes(8)) -ne "UnityFS`0" -or (Read-BigEndian $r 4) -ne 8) {
            throw "Unsupported UnityFS header: $group"
        }
        foreach ($field in 1,2) {
            while ($r.ReadByte()) { if ($stream.Position -gt 256) { throw 'Bad UnityFS version' } }
        }
        if ((Read-BigEndian $r 8) -ne $file.Length) { throw "Bundle length mismatch: $group" }
        $info = Read-BigEndian $r 4
        $stream.Position += 4
        if ((Read-BigEndian $r 4) -ne 0x243) { throw "Unsupported UnityFS flags: $group" }
        # Aligned block directory, then a contiguous SerializedFile v22 and .resS.
        $start = (($stream.Position + 15) -band -16) + (($info + 15) -band -16)
        $stream.Position = $start + 8
        if ((Read-BigEndian $r 4) -ne 22) { throw "Unsupported serialized file: $group" }
        $stream.Position = $start + 24
        $res = ($start + (Read-BigEndian $r 8) + 15) -band -16
        $base = $start + (Read-BigEndian $r 8)
        if ($base -le $start -or $base -gt 256MB -or $res -le $base -or $res -gt $file.Length) {
            throw "Invalid serialized file bounds: $group"
        }
        $stream.Position = $start + 48
        while ($r.ReadByte()) { if ($stream.Position -gt $start+256) { throw 'Bad Unity version' } }
        $stream.Position += 4
        if (!$r.ReadBoolean()) { throw "Missing type tree: $group" }
        $count = $r.ReadInt32()
        $keep = @{}
        $iconsByType = @{}
        $types = @{}
        $scripts = @()
        for ($i=0; $i -lt $count; $i++) {
            $class = $r.ReadInt32()
            $stream.Position += 3
            if ($class -eq 114) {
                $id = [BitConverter]::ToString($r.ReadBytes(16)).Replace('-','').ToLowerInvariant()
                $scripts += $id
                if ($group -in 'qdb','world','static' -or
                    ($group -eq 'duplicates' -and $id -in $duplicateScripts) -or
                    ($group -eq 'pooled_prefabs' -and $id -in $prefabScripts)) { $keep[$i] = $true }
                if ($group -eq 'qdb' -and $id -in $iconTypes) { $iconsByType[$i] = $true }
            } elseif ($class -in 28,213,142) {
                $types[$class] = $i
                $keep[$i] = $true
            }
            $stream.Position += 16
            $nodes = $r.ReadInt32()
            $strings = $r.ReadInt32()
            $stream.Position += 32L*$nodes + $strings
            $dependencies = $r.ReadInt32()
            $stream.Position += 4L*$dependencies
            if ($stream.Position -gt $base) { throw "Invalid type tree: $group" }
        }
        $total = $r.ReadInt32()
        $table = ($stream.Position+3) -band -4
        if ($total -le 0 -or $table+24L*$total -gt $base -or $types.Count -ne 3) {
            throw "Invalid object table or missing Unity types: $group"
        }
        return @{ Group=$group; Path=$file.FullName; Length=$file.Length; Base=$base; Res=$res
            Total=$total; Table=$table; Tex=$types[28]; Sprite=$types[213]; Keep=$keep
            IconTypes=$iconsByType; Scripts=$scripts; Modified=$file.LastWriteTimeUtc }
    } finally { $r.Dispose() }
}

$icons = @{}
$sprites = @{}
$textures = @{}
$log = [Collections.Generic.List[string]]::new()
function Read-Objects($s) {
    $group = $s.Group
    Write-Host "Reading $group ($($s.Total) entries)"
    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($s.Path))
    $writer = [IO.BinaryWriter]::new($zip.CreateEntry("$group.objects").Open())
    try {
        $header = $reader.ReadBytes($s.Base)
        if ($header.Length -ne $s.Base) { throw "Truncated $group" }
        # Header includes the Unity type trees, path IDs, offsets and external references.
        $writer.Write([int]$s.Base)
        $writer.Write($header)
        $keep = $s.Keep
        $saved = 0
        for ($i=0; $i -lt $s.Total; $i++) {
            $p = $s.Table + 24*$i
            $type = [BitConverter]::ToInt32($header,$p+20)
            if (!$keep[$type]) { continue }
            $id = [BitConverter]::ToInt64($header,$p)
            $start = $s.Base + [BitConverter]::ToInt64($header,$p+8)
            $size = [BitConverter]::ToInt32($header,$p+16)
            if ($start -lt $s.Base -or $size -lt 0 -or $start+$size -gt $s.Res) { throw "Invalid entry $group $id" }
            $reader.BaseStream.Position = $start
            $blob = $reader.ReadBytes($size)
            if ($blob.Length -ne $size) { throw "Short read $group $id" }
            $writer.Write([int]$i)
            $writer.Write($size)
            $writer.Write($blob)
            $saved++
            $icon = $s.IconTypes[$type]
            if (!$icon -and $type -ne $s.Sprite -and $type -ne $s.Tex) { continue }
            $q = if ($icon) { 28 } else { 0 }
            $n = [BitConverter]::ToInt32($blob,$q)
            $q += 4
            if ($n -lt 0 -or $n+$q -gt $size) { throw "Unexpected name $group $id" }
            $name = [Text.Encoding]::UTF8.GetString($blob,$q,$n)
            $q += (($n+3) -band -4)
            if ($icon) {
                $sid = [BitConverter]::ToInt64($blob,$q+12)
                if ($sid -ne 0) { $icons[$sid] = $true }
            } elseif ($type -eq $s.Sprite) {
                # Unity 6 Sprite, skip the tag array, atlas pointer and texture file ID.
                $q += 84
                $tags = [BitConverter]::ToInt32($blob,$q)
                $q += 4
                for ($j=0; $j -lt $tags; $j++) {
                    $len = [BitConverter]::ToInt32($blob,$q)
                    $q += 4 + (($len+3) -band -4)
                }
                $tid = [BitConverter]::ToInt64($blob,$q+16)
                $sprites[$id] = $tid
            } else {
                $textures[$id] = @{Group=$group; Name=$name; Offset=$start; Size=$size}
            }
        }
        $log.Add("$group $saved objects")
    } finally { $reader.Dispose(); $writer.Dispose() }
}

function Read-Pixels($s) {
    $group = $s.Group
    Write-Host "Reading $group textures"
    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($s.Path))
    try {
        foreach ($id in $textures.Keys) {
            $tex = $textures[$id]
            if ($tex.Group -ne $group) { continue }
            if (!$wanted.ContainsKey($id) -and $tex.Name -notmatch '^(classIcon|weaponIcon|trait|uiBuff|uiStat|uiIconSkill|uiClass|uiFaction|aegis$|spearsReach$|mend$|slipstream$|stormlance$|fortress$|bastion$|spiritBlade$|vigil$|unyielding$|retribution$)') { continue }
            # Inline pixels are already in the object stream.
            if ($tex.Size -lt 104) { continue }
            $reader.BaseStream.Position = $tex.Offset + $tex.Size - 104
            $start = $s.Res + $reader.ReadInt64()
            $size = $reader.ReadInt32()
            if ($reader.ReadInt32() -ne 87 -or $reader.ReadByte() -ne 97) {
                $log.Add("Check inline texture $group $id $($tex.Name)")
                continue
            }
            if ($start -lt $s.Res -or $size -le 0 -or $start+$size -gt $s.Length) { throw "Unexpected texture range $id" }
            $reader.BaseStream.Position = $start
            $dst = $zip.CreateEntry("pixels/$group-$id.bin").Open()
            try {
                while ($size -gt 0) {
                    $data = $reader.ReadBytes([Math]::Min(1048576,$size))
                    if (!$data.Length) { throw "Short texture read $id" }
                    $dst.Write($data,0,$data.Length)
                    $size -= $data.Length
                }
            } finally { $dst.Dispose() }
            $log.Add("Texture $group $id $($tex.Name)")
        }
    } finally { $reader.Dispose() }
}

$specs = foreach ($group in 'qdb','world','static','duplicates','pooled_prefabs') { Read-BundleLayout $group }
$missing = @($duplicateScripts | Where-Object { $_ -notin $specs[3].Scripts })
$missing += @($prefabScripts | Where-Object { $_ -notin $specs[4].Scripts })
if ($specs[0].IconTypes.Count -ne $iconTypes.Count -or $missing.Count) {
    throw "Unity script IDs changed. Review collector for build $build."
}
$work = Join-Path $dir ([guid]::NewGuid().ToString())
$stage = Join-Path $work 'files'
$archive = Join-Path $work 'export.tar'
$inputs = [ordered]@{
    'build_version.json' = $version
    'quantumDatabase.bin' = Join-Path $streaming 'quantumDatabase.bin'
    'global-metadata.dat' = Join-Path $data 'il2cpp_data/Metadata/global-metadata.dat'
    'catalog.bin' = Join-Path $aa 'catalog.bin'
    'resources.assets' = Join-Path $data 'resources.assets'
    'resources.assets.resS' = Join-Path $data 'resources.assets.resS'
}
if ($Mode -eq 'Diagnostic') {
    $inputs['settings.json'] = Join-Path $aa 'settings.json'
    $inputs['catalog.hash'] = Join-Path $aa 'catalog.hash'
}
$utf8 = [Text.UTF8Encoding]::new($false)
try {
    [void][IO.Directory]::CreateDirectory($stage)
    foreach ($name in $inputs.Keys) {
        [IO.File]::Copy($inputs[$name], (Join-Path $stage $name))
    }
    $zip = [IO.Compression.ZipFile]::Open((Join-Path $stage 'class-data.zip'), 'Create')
    try {
        foreach ($s in $specs) { Read-Objects $s }
        $wanted = @{}
        foreach ($sid in $icons.Keys) {
            if (!$sprites.ContainsKey($sid)) { $log.Add("Missing sprite $sid"); continue }
            $tid = $sprites[$sid]
            if (!$textures.ContainsKey($tid)) { $log.Add("Missing texture $tid for $sid"); continue }
            $wanted[$tid] = $true
        }
        if (!$wanted.Count) { throw 'No referenced icon textures found' }
        foreach ($s in $specs) { Read-Pixels $s }
        $report = [IO.StreamWriter]::new($zip.CreateEntry('inventory.txt').Open())
        try { foreach ($line in $log) { $report.WriteLine($line) } } finally { $report.Dispose() }
    } finally { $zip.Dispose() }
    $bundles = foreach ($s in $specs) {
        $file = Get-Item -LiteralPath $s.Path
        if ($file.LastWriteTimeUtc -ne $s.Modified -or $file.Length -ne $s.Length) { throw "Changed during export: $file" }
        $entry = [ordered]@{ name=$file.Name; size=$s.Length; objects=$s.Total }
        if ($Mode -eq 'Diagnostic') {
            $entry.layout = @{ table=$s.Table; data=$s.Base; resources=$s.Res; scripts=$s.Scripts }
        }
        $entry
    }
    if ([string](Get-Content -Raw -LiteralPath $version | ConvertFrom-Json).SvnRevision -ne $build) {
        throw 'Game revision changed during export'
    }
    $files = foreach ($file in Get-ChildItem -LiteralPath $stage -File) {
        if (!$file.Length) { throw "Empty file: $file" }
        [ordered]@{ name=$file.Name; size=$file.Length; sha256=(Get-FileHash -LiteralPath $file.FullName).Hash }
    }
    $warnings = @($log | Where-Object { $_ -match '^(Missing|Check)' })
    foreach ($message in $warnings) { Write-Warning $message }
    $manifest = [ordered]@{
        exporterVersion=1; build=$build; mode=$Mode; createdUtc=[datetime]::UtcNow.ToString('o')
        bundles=$bundles; files=$files; warnings=$warnings
    }
    [IO.File]::WriteAllText((Join-Path $stage 'manifest.json'), ($manifest | ConvertTo-Json -Depth 8), $utf8)
    $names = @($files.name) + 'manifest.json'
    & $tar -cf $archive -C $stage @names
    if ($LASTEXITCODE) { throw 'TAR creation failed' }
    $members = @(& $tar -tf $archive)
    if ($LASTEXITCODE -or (Compare-Object $names $members)) { throw 'TAR verification failed' }
    [IO.File]::Move($archive,$output)
    Write-Host "Finished: $output"
} finally {
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}
