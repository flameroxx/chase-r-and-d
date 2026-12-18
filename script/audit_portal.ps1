# Leitura estática. Não extrai, importa, avalia nem imprime registros comerciais.
param([Parameter(Mandatory)][string] $Archive)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
function Read-ProjectFile([string]$name) {
  [IO.File]::ReadAllText((Join-Path $root $name))
}
function Read-SourceFile([string]$name) {
  $entry = $archiveFile.GetEntry($name)
  if (!$entry -or $entry.Length -gt 4MB) { throw 'Entrada inesperada no pacote.' }
  $reader = [IO.StreamReader]::new($entry.Open())
  try { $reader.ReadToEnd() } finally { $reader.Dispose() }
}
function Compare-Sets([string]$label, $source, $destination) {
  $a = @($source | Sort-Object -CaseSensitive -Unique)
  $b = @($destination | Sort-Object -CaseSensitive -Unique)
  if (!$a.Count -or !$b.Count -or (Compare-Object -CaseSensitive $a $b)) { throw "Divergência em $label" }
  Write-Output "$label OK ($($a.Count))"
}
function Get-Names([string]$body) {
  [regex]::Matches($body, "['""]([A-Za-z0-9]+)['""]") | ForEach-Object { $_.Groups[1].Value }
}
function Get-Fields([string]$name) {
  $value = [regex]::Match($ruby,"(?m)^    $name = (?<expr>[\s\S]*?)\.freeze").Groups['expr'].Value
  if (!$value) { throw 'Constante Ruby ausente' }
  foreach ($match in [regex]::Matches($value, '%w\[([^]]+)\]|\b[A-Z][A-Z_]+\b')) {
    if ($match.Groups[1].Success) { $match.Groups[1].Value -split '\s+' | Where-Object { $_ } }
    else { Get-Fields $match.Value }
  }
}
function Get-UiFunctions([string]$source) {
  [regex]::Matches($source,'\bfunction\s+(\w+)') | ForEach-Object { $_.Groups[1].Value }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archiveFile = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive).ProviderPath)
try {
  $backend = Read-SourceFile 'src/server.js'
  $arrays = @{}
  foreach ($match in [regex]::Matches($backend,'(?m)^const (\w+)=(?:new Set\()?\[([^\]]*)\]')) {
    $items = @(Get-Names $match.Groups[2].Value)
    foreach ($ref in [regex]::Matches($match.Groups[2].Value,'\.\.\.(\w+)')) {
      $items += @($arrays[$ref.Groups[1].Value])
    }
    $arrays[$match.Groups[1].Value] = $items
  }
  $ruby = Read-ProjectFile 'app/services/portal/fields.rb'
  Compare-Sets 'Campos' $arrays.fields (Get-Fields 'ALL')
  Compare-Sets 'Edição restrita' $arrays.locked (Get-Fields 'LOCKED')
  Compare-Sets 'Visualização restrita' $arrays.pricingOnly (Get-Fields 'PRIVATE')
  Compare-Sets 'Cronograma' $arrays.productScheduleFields (Get-Fields 'SCHEDULE')
  Compare-Sets 'Datas compartilhadas' $arrays.orderDateFields (Get-Fields 'ORDER_DATES')

  $original = (Read-SourceFile 'src/client.js') + (Read-SourceFile 'src/drop-client.js') + (Read-SourceFile 'src/penalty.js')
  $client = Read-ProjectFile 'public/portal/portal.mjs'
  $old = @(Get-UiFunctions $original.Replace('premiumSupplier','usesContractWorkflow'))
  $new = @(Get-UiFunctions $client)
  if (!$old.Count -or @($old | Where-Object {$_ -cnotin $new}).Count) {throw 'Função da interface ausente'}
  "Funções nomeadas da interface OK ($($old.Count))"
  $originalStyle = ((Read-SourceFile 'src/style.css') + (Read-SourceFile 'src/drops.css')).Replace('owner-joao','owner-team')
  if (($originalStyle -replace '\s','') -cne ((Read-ProjectFile 'public/portal/portal.css') -replace '\s','')) {
    throw 'Diferença nos estilos'
  }
  'CSS de produtos e coleções OK'
  $markup = Read-SourceFile 'src/index.html'
  $view = Read-ProjectFile 'app/views/portal/index.html.erb'
  foreach ($id in [regex]::Matches($markup,'id="([\w-]+)"')) {
    if (!$view.Contains($id.Value)) { throw 'Elemento de interface ausente' }
  }
  'Elementos da página principal OK'

  $text = (Get-ChildItem -LiteralPath (Join-Path $root 'app'),(Join-Path $root 'public'),(Join-Path $root 'db'),(Join-Path $root 'config') -File -Recurse |
    ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join [Environment]::NewLine
  $catalog = [regex]::Match($original, '(?s)const modelCatalog\s*=\s*(\[.*?\]);').Groups[1].Value
  if (!$catalog) {throw 'Catálogo de referência não identificado'}
  $models = @(ConvertFrom-Json -InputObject $catalog)
  foreach ($name in $models) {
    if ($text.Contains('"' + $name + '"') -or $text.Contains("'" + $name + "'")) {throw 'Modelo comercial incorporado ao código'}
  }
  "Verificação do catálogo OK ($($models.Count) nomes)"
  $count = 0
  foreach ($entry in $archiveFile.Entries | Where-Object { $_.FullName -match '^test-data/[^/]+\.json$' }) {
    $data = ConvertFrom-Json -InputObject (Read-SourceFile $entry.FullName) -AsHashtable
    foreach ($item in $data.products) {
      if ($item.id.Length -gt 5 -and $text.Contains($item.id)) {throw 'ID comercial presente'}
      if ($item.supplier_id.Length -gt 4 -and $text.Contains($item.supplier_id)) {throw 'Fornecedor incorporado ao código'}
      $count++
    }
    foreach ($key in $data.assets.psbase.Keys) {
      if ($key.Length -gt 5 -and $text.Contains($key)) {throw 'Chave de anexo presente'}
    }
  }
  if (!$count) {throw 'Arquivo sem produtos de referência'}
  "Verificação de IDs comerciais e chaves de anexo OK ($count produtos)"
} finally {
  $archiveFile.Dispose()
}
