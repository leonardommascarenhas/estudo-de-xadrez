# Baixa o Node.js e o Stockfish dos sites oficiais para a pasta "motor". Nada e instalado no Windows.
# Para trocar de versao, mude o endereco e o hash: cada PC baixa a nova ao abrir o app.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$motor = Join-Path $PSScriptRoot 'motor'
New-Item -ItemType Directory -Force -Path $motor | Out-Null

$programas = @(
  @{ nome = 'Node.js (96 MB)'; exe = 'node.exe'; zip = $false
     url = 'https://nodejs.org/dist/v26.15.1/win-x64/node.exe'
     sha = 'b1ace379282a421fdd144e7b4b6870bec23daba268f8919e3405b307d7c5500e' },
  @{ nome = 'Stockfish 19 (78 MB)'; exe = 'stockfish.exe'; zip = $true
     url = 'https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip'
     sha = '3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7' }
)

function Baixar($p) {
  Write-Host "Baixando $($p.nome)..."
  $final = Join-Path $motor $p.exe
  $tmp = "$final.baixando"
  $curl = Join-Path $env:SystemRoot 'System32\curl.exe'
  if (Test-Path $curl) {
    & $curl -L --fail --retry 3 --progress-bar -o $tmp $p.url
    if ($LASTEXITCODE) { throw "nao consegui baixar (curl $LASTEXITCODE)." }
  } else {
    Invoke-WebRequest -Uri $p.url -OutFile $tmp -UseBasicParsing
  }
  if ((Get-FileHash -Algorithm SHA256 -Path $tmp).Hash -ne $p.sha) {
    Remove-Item $tmp
    throw "O arquivo do $($p.nome) veio diferente do esperado e foi apagado."
  }
  if ($p.zip) {
    $zip = "$final.zip"
    $pasta = Join-Path $motor 'temp'
    Move-Item -Force $tmp $zip
    Expand-Archive -Path $zip -DestinationPath $pasta -Force
    $exe = Get-ChildItem -Path $pasta -Recurse -Filter '*.exe' | Select-Object -First 1
    Copy-Item -Force (Join-Path $exe.DirectoryName 'Copying.txt') (Join-Path $motor 'stockfish-licenca.txt')
    Move-Item -Force $exe.FullName $final
    Remove-Item -Recurse -Force $pasta
    Remove-Item -Force $zip
  } else {
    Move-Item -Force $tmp $final
  }
}

foreach ($p in $programas) {
  $final = Join-Path $motor $p.exe
  $marca = "$final.versao"
  $tem = Test-Path $final
  if ($tem -and (Test-Path $marca) -and (Get-Content $marca -TotalCount 1) -eq $p.sha) { continue }
  try {
    Baixar $p
    Set-Content -Path $marca -Value $p.sha
  } catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    if (-not $tem) { exit 1 }
    Write-Host 'Seguindo com a versao que ja esta no PC.'
  }
}
exit 0
