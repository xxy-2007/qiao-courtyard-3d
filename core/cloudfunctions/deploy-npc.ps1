param([string]$Cli)
$ErrorActionPreference = 'Stop'
$envId = 'cloud1-d8gbh655uf11690fc'
$appId = 'wxef667d75015f86eb'
$function = 'jiangxinNpcTalk'
if (-not $Cli) {
    $tencent = Join-Path ${env:ProgramFiles(x86)} 'Tencent'
    $Cli = Get-ChildItem -Path "$tencent/*/cli.bat" | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Cli -or -not (Test-Path -LiteralPath $Cli)) { throw 'WeChat developer tools CLI was not found.' }
$state = Join-Path $env:LOCALAPPDATA "JiangxinNpc/$envId"
$binding = Join-Path $state 'binding.dpapi'
if (-not (Test-Path -LiteralPath $binding)) { throw 'Set DEEPSEEK_API_KEY in cloud function settings or deploy from the Windows account that enrolled this service.' }
$stageRoot = [IO.Path]::GetFullPath((Join-Path $state 'staging'))
$stage = [IO.Path]::GetFullPath((Join-Path $stageRoot ([Guid]::NewGuid().ToString('N'))))
$target = Join-Path $stage $function
New-Item -ItemType Directory -Path $target -Force | Out-Null
try {
    foreach ($name in 'index.js','dialogue.js','witnesses.json','package.json','config.json') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot "$function/$name") -Destination $target
    }
    $sealed = ConvertTo-SecureString ([IO.File]::ReadAllText($binding))
    $mount = [Net.NetworkCredential]::new('', $sealed).Password
    [IO.File]::WriteAllText((Join-Path $target 'server-binding.json'), $mount, [Text.UTF8Encoding]::new($false))
    $log = & $Cli cloud functions deploy --env $envId --paths $target --appid $appId --remote-npm-install --lang en 2>&1
    $log | ForEach-Object { Write-Output "$_" }
    if ($LASTEXITCODE -ne 0 -or ($log -match '\[error\]|deploy failed')) { throw 'Cloud function deployment failed.' }
} finally {
    $resolved = [IO.Path]::GetFullPath($stage)
    if ($resolved.StartsWith(($stageRoot + [IO.Path]::DirectorySeparatorChar), [StringComparison]::OrdinalIgnoreCase) -and (Split-Path $resolved -Leaf) -match '^[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
